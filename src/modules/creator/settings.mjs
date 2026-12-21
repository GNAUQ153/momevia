import { localizedError } from '../../shared/http.mjs';

const featureNames = ['profiles', 'assets', 'publish'];

export function creatorSettings(state, defaults) {
  const saved = state.creatorSettings;
  const activated = saved?.activated === true;
  const profiles = saved?.features?.profiles ?? (defaults.profiles || activated);
  const publish = saved?.features?.publish ?? (defaults.publish || activated);
  return {
    enabled: saved?.enabled ?? profiles,
    partial: saved?.enabled === undefined && profiles && !publish,
    revision: saved?.revision ?? 0,
    activated,
    features: {
      profiles,
      assets: saved?.features?.assets ?? defaults.assets,
      publish,
    },
    updatedAt: saved?.updatedAt ?? null,
  };
}

export function creatorFeatures(state, defaults) {
  const { features } = creatorSettings(state, defaults);
  const saved = state.creatorSettings;
  const profileIntake = features.profiles;
  const publicationIntake = profileIntake && features.publish;
  return {
    ...defaults,
    profiles: profileIntake || saved?.retained?.profiles === true,
    assets: features.assets,
    assetDistribution: features.assets || saved?.retained?.assets === true,
    publish: publicationIntake || saved?.retained?.publish === true,
    accepting: saved?.enabled !== false,
    profileIntake,
    publicationIntake,
  };
}

export function updateCreatorSettings(state, actor, input, defaults) {
  const current = creatorSettings(state, defaults);
  const changeFeature = Object.hasOwn(input, 'feature');
  if (Object.keys(input).length !== (changeFeature ? 3 : 2) || typeof input.enabled !== 'boolean' ||
      (changeFeature && !featureNames.includes(input.feature)) ||
      !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0)
    throw localizedError(422, 'errors.validation');
  if (input.expectedRevision !== current.revision) throw localizedError(409, 'errors.validation');
  const before = creatorFeatures(state, defaults);
  const next = {
    ...state.creatorSettings,
    revision: current.revision + 1,
    updatedAt: new Date().toISOString(),
  };
  if (changeFeature) {
    next.features = { ...next.features, [input.feature]: input.enabled };
    next.retained = { profiles: before.profiles, publish: before.publish, assets: before.assetDistribution };
  } else {
    next.enabled = input.enabled;
    next.activated = current.activated || input.enabled;
  }
  state.creatorSettings = next;
  const wasEnabled = changeFeature ? current.features[input.feature] : current.enabled;
  state.audit.push({ type: 'settings', actorId: actor.sub, decision: input.enabled ? 'enable' : 'pause',
    ...(changeFeature && { feature: input.feature }),
    from: wasEnabled ? 'enabled' : 'paused', to: input.enabled ? 'enabled' : 'paused',
    revision: next.revision, at: next.updatedAt });
  return { settings: creatorSettings(state, defaults), flags: creatorFeatures(state, defaults) };
}
