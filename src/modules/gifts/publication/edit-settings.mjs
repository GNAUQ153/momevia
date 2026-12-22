import { dataPath } from '../../../shared/paths.mjs';
import { JsonRepository } from '../../../shared/storage.mjs';
import { localizedError } from '../../../shared/http.mjs';
import { fields } from '../../../shared/canvas-errors.mjs';

const defaultSettings = { available_edit: 1, revision: 0 };
const conflict = () => localizedError(409, 'admin.gifts.systemEditConflict');
export const defaultGiftEditSettings = () => ({ ...defaultSettings, writable: false });

export function createGiftEditSettings(client) {
  const repository = client ? null : new JsonRepository(dataPath('gifts', 'edit-settings.json'), defaultSettings);
  return {
    async get(connection) {
      if (repository) {
        const { available_edit, revision } = repository.read();
        return { available_edit, revision, writable: true };
      }
      try {
        const [[row]] = await (connection ?? client).execute('SELECT available_edit,revision FROM gift_edit_settings WHERE id=1' +
          (connection ? ' FOR SHARE' : ''));
        if (row) return { available_edit: Number(row.available_edit), revision: Number(row.revision), writable: true };
      } catch (error) {
        if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
      }
      return defaultGiftEditSettings();
    },
    async save(actor, input) {
      fields(input, ['available_edit', 'expectedRevision']);
      const { available_edit, expectedRevision } = input;
      if (!Number.isSafeInteger(available_edit) || available_edit < 1 || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
        throw localizedError(422, 'errors.validation');
      const next = { available_edit, revision: expectedRevision + 1, writable: true };
      if (repository) {
        if (repository.read().revision !== expectedRevision) throw conflict();
        repository.write({ available_edit, revision: next.revision, updatedBy: actor.sub, updatedAt: new Date().toISOString() });
      } else {
        const current = await this.get();
        if (!current.writable) throw localizedError(503, 'admin.gifts.systemEditUnavailable');
        const [result] = await client.execute(`UPDATE gift_edit_settings SET available_edit=?,revision=revision+1,
          updated_by=?,updated_at=UTC_TIMESTAMP(3) WHERE id=1 AND revision=?`, [available_edit, actor.sub, expectedRevision]);
        if (!result.affectedRows) throw conflict();
      }
      return next;
    },
  };
}
