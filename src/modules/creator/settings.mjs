import { localizedError } from '../../shared/http.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';

const featureNames = ['profiles', 'assets', 'publish', 'subscription', 'sales', 'payouts'];
const invalid = () => { throw localizedError(422, 'errors.validation'); };

export function creatorSettings(state, config) {
  const saved = state.creatorSettings;
  const features = Object.fromEntries(featureNames.map(name => [name, saved?.features?.[name] ?? true]));
  return {
    enabled: saved?.enabled ?? true,
    partial: saved?.enabled === undefined && features.profiles && !features.publish,
    revision: saved?.revision ?? 0,
    activated: saved?.activated === true,
    features,
    billing: config.view(saved?.billing),
    updatedAt: saved?.updatedAt ?? null,
  };
}

export function creatorFeatures(state, config) {
  const { features, billing, enabled } = creatorSettings(state, config);
  const retained = state.creatorSettings?.retained;
  const profileIntake = features.profiles;
  const publicationIntake = profileIntake && features.publish;
  return {
    ...features,
    profiles: profileIntake || retained?.profiles === true,
    assetDistribution: features.assets || retained?.assets === true,
    publish: publicationIntake || retained?.publish === true,
    accepting: enabled, profileIntake, publicationIntake,
    paymentReady: billing.paymentReady, payoutReady: billing.payoutReady,
    annualFeeVnd: billing.annualFeeVnd, feeBps: billing.feeBps,
  };
}

export function updateCreatorSettings(state, actor, input, config) {
  requireAdminPermission(actor, 'operations');
  const current = creatorSettings(state, config);
  const changeFeature = Object.hasOwn(input, 'feature');
  const changeBilling = Object.hasOwn(input, 'billing');
  if (Object.keys(input).length !== (changeFeature ? 3 : 2) ||
      (changeBilling ? changeFeature : typeof input.enabled !== 'boolean') ||
      (changeFeature && !featureNames.includes(input.feature)) ||
      !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) invalid();
  if (input.expectedRevision !== current.revision) throw localizedError(409, 'errors.validation');
  if (changeBilling || featureNames.slice(3).includes(input.feature)) requireAdminPermission(actor, 'finance');
  const before = creatorFeatures(state, config);
  const next = { ...state.creatorSettings, revision: current.revision + 1, updatedAt: new Date().toISOString() };
  if (changeBilling) {
    next.billing = config.update(state, input.billing);
    const snapshot = ({ annualFeeVnd, feeBps, source }) => ({ annualFeeVnd, feeBps, source });
    state.audit.push({ type: 'settings', actorId: actor.sub, decision: 'billing', revision: next.revision,
      previousBilling: snapshot(current.billing), newBilling: snapshot(next.billing),
      collectionKeysChanged: !!input.billing.credentials, payoutKeysChanged: !!input.billing.payoutCredentials, at: next.updatedAt });
  } else {
    if (changeFeature) {
      next.features = { ...next.features, [input.feature]: input.enabled };
      next.retained = { profiles: before.profiles, publish: before.publish, assets: before.assetDistribution };
    } else {
      next.enabled = input.enabled;
      next.activated = current.activated || input.enabled;
    }
    const wasEnabled = changeFeature ? current.features[input.feature] : current.enabled;
    state.audit.push({ type: 'settings', actorId: actor.sub, decision: input.enabled ? 'enable' : 'pause',
      ...(changeFeature && { feature: input.feature }),
      from: wasEnabled ? 'enabled' : 'paused', to: input.enabled ? 'enabled' : 'paused',
      revision: next.revision, at: next.updatedAt });
  }
  state.creatorSettings = next;
  return { settings: creatorSettings(state, config), flags: creatorFeatures(state, config) };
}
