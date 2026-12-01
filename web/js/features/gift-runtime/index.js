import {tactilePaper} from '../../shared/canvas/tactile-paper.js';
import {dimensionalObject} from '../../shared/canvas/object-construction.js';
import { reflowSceneNodes,growReadingSurfaces } from './reflow.js';
import {ENVELOPE_SOURCE_PRESET} from '../../shared/canvas/studio-constants.js';
import { fittedPage,bodyFit,pageChunks } from './page-fit.js';
import { mountReplyComposer } from '../gifts/reply-composer.js';
import { mountSceneReading } from '../gifts/scene-reading.js';
import { invitationChapters } from '../../shared/canvas/invitation-chapters.js';
import { mountInvitationChapters } from './invitation-chapters.js';
import { scenePresentation } from '../../shared/canvas/scene-presentation.js';
import { isSceneFooter, sceneFrameLayout } from '../../shared/canvas/scene-footer.js';
import { isPaperTransition, sceneDirection } from './scene-transition.js';
import { supportsStationery } from '../../shared/canvas/popup-stationery.js';
import { responsiveTextSize,responsiveControlSize } from '../../shared/canvas/responsive-type.js';
import { eventMapUrl, eventCalendar } from '../../shared/canvas/event-actions.js';
import { publicInvitation } from '../../shared/canvas/invitation.js';
import { isGardenDocument } from '../../shared/canvas/garden-tea.js';
import { coverHasRecipient, displayRecipient } from '../../shared/recipient-naming.js';
import { validateDocument, runtimeVersionFor } from "../../shared/canvas/schema.js";
import { message, setAttr, setText, t } from "../../core/i18n.js";
import { focusVisibleTarget } from "../../core/motion.js";
import { studioAtmosphere } from '../../shared/canvas/studio-envelope-atmosphere.js';
import { applyStudioBackdrop, studioParticlePreset, playStudioBurst, playStudioFall } from './studio-envelope-atmosphere.js';
import { STUDIO_ENVELOPE_CONSTRUCTION } from '../../shared/canvas/studio-envelope-art.js';
import { createStudioPocket, layoutStudioEnvelope } from './studio-envelope-layout.js';
import { playStationeryEnvelope } from './stationery-envelope.js';
import { STATIONERY_ENVELOPE } from '../../shared/canvas/stationery-envelope.js';
import { renderElement, fitCanvasText, applyLayout, updateElementCopy, applyStationerySurface } from "./renderer.js";
import {NATURAL_ARTWORK_LABEL} from '../../shared/canvas/event-media.js';
import { builtinPreset } from '../../shared/canvas/effects.js';
import { applySurface, createMotion, playAmbience, playElement, playReaction, sceneTransition } from "./effects.js";
import { playCelebrations } from './celebrations.js';
import { createSceneNavigation } from './scene-navigation.js';
import { createSoundPlayer } from './audio.js';
import { DRIVE_BLOCKS } from '../../shared/canvas/drive-elements.js';
import {DRIVE_OPENING_PRESETS} from '../../shared/canvas/natural-objects.js';
import { createSoundtrackPlayback } from './soundtrack.js';
import { playGiftUnboxing } from '../gifts/christmas.js';
import { opening3dControl } from '../../shared/canvas/opening-3d.js';
import { coverIllustration, threeDesignData } from './three-data.js';
import { originalDefinition } from '../../shared/canvas/originals-data.js';
import { playThreeOpening } from './three-opening.js';
import { mountSenderEnvelope } from './sender-envelope.js';
import { signatureOpening, playSignatureOpening } from './signature-opening.js';
import { stationeryFlow } from '../../shared/canvas/stationery-flow.js';
export { renderElement, applyLayout, resolveText } from "./renderer.js";

export function mountPlayer(
  root,
  {
    document: input,
    templateId,
    assetUrl,
    invitation,
    mode = "preview",
    replyAdapter,
    onSceneChange = () => {},
    effectPreview,
    christmasGift = false,
    runtimeVersion = runtimeVersionFor(input),
  } = {},
) {
  if (runtimeVersion !== runtimeVersionFor(input))
    throw new Error(t("gift.runtime.unsupportedVersion"));
  if (!["preview", "public"].includes(mode))
    throw new Error(t("gift.runtime.invalidMode"));
  let document = validateDocument(input, {
    mode: mode === "public" ? "publish" : "draft",
    requiredBindings: [],
  });
  const recipientContainer = mode === 'public' ? root.closest?.('.recipient-shell') : null;
  const recipientPage = recipientContainer?.closest('#main > .recipient-section');
  const inlineTrial = mode === 'preview' && root.closest?.('.guest-trial');
  const gardenFrame = recipientContainer && isGardenDocument(document);
  if (gardenFrame) {
    recipientContainer.classList.add('recipient-shell-garden');
    recipientContainer.closest('.recipient-section')?.classList.add('recipient-section--garden');
    globalThis.document.documentElement.classList.add('has-garden-gift');
  }
  if (recipientContainer) {
    const size = document.artboard.baseSize;
    recipientContainer.style.setProperty('--gift-artboard-ratio', String(size.width / size.height));
    recipientContainer.style.setProperty('--gift-content-limit', `${document.responsive.desktop.maxContentWidth}px`);
  }
  root.style.setProperty('--gift-artboard-ratio',String(document.artboard.baseSize.width/document.artboard.baseSize.height));
  root.style.setProperty('--gift-content-limit',`${document.responsive.desktop.maxContentWidth}px`);
  let activeSceneId = effectPreview?.sceneId || document.entrySceneId,
    disposed = false,
    sceneController = null,
    resizeObserver = null,
    navigationIntent = null;
  const screenFit = document.responsive.sceneOverflow === 'screen-fit';
  const shell = globalThis.document.createElement("div");
  shell.className = `gift-runtime gift-runtime-mode-${mode}`;
  if (screenFit) shell.dataset.screenFit = '';
  const letterSuite = document.elements.some(e => e.props.preset === STATIONERY_ENVELOPE);
  if (letterSuite) {
    shell.classList.add('gift-runtime-letter-suite');
    recipientPage?.classList.add('recipient-section--letter-suite');
  }
  const driveDocument=document.elements.some(e=>DRIVE_BLOCKS.some(([id])=>id===e.props.kind)||DRIVE_OPENING_PRESETS.includes(e.props.preset)||e.accessibility?.label==='Momevia Drive vinyl v1');
  if(driveDocument){shell.classList.add('gift-runtime-drive');recipientContainer?.classList.add('recipient-shell-drive');recipientContainer?.closest('.recipient-section')?.classList.add('recipient-section--drive');}
  const stationery = document.elements.some(e => e.props.kind === 'signature-stationery-paper');
  const category = originalDefinition(templateId)?.category;
  const threeKind = stationery && ['christmas', 'birthday', 'graduation', 'wedding'].includes(category) ? category : null;
  if (stationery || document.elements.some(e => e.props.stickerId === 'originals-illustration'))
    shell.classList.add('gift-runtime-originals');
  if (isGardenDocument(document)) shell.classList.add('gift-runtime-garden');
  if (document.personalization) shell.classList.add('gift-runtime-personalized');
  if (document.personalization && document.personalization.mode !== 'manual' && !coverHasRecipient(document)) {
    const dedication = globalThis.document.createElement('h1');
    dedication.className = 'recipient-dedication';
    setText(dedication, message('recipient.address', { name: displayRecipient(document) }));
    shell.append(dedication);
  }
  if(document.elements.some(e=>(e.id==='reply-object-paper'||e.id.startsWith('reply-object-paper-'))&&e.type==='image'&&e.accessibility?.label===NATURAL_ARTWORK_LABEL)){
    shell.classList.add('is-natural-stationery');
    const accent=document.elements.find(e=>e.type==='button'&&e.props.color)?.props.color;
    if(accent)shell.style.setProperty('--stationery-accent',accent);
  }
  if(effectPreview?.family)shell.dataset.effectPreview=effectPreview.family;
  if (mode !== 'public') shell.style.maxWidth = `${document.responsive.desktop.maxContentWidth}px`;
  const marker = globalThis.document.createElement("p");
  marker.className = "gift-runtime-mode-label";
  setText(marker, mode === "preview" ? message("gift.player.previewMode") : "");
  const status = globalThis.document.createElement("p");
  status.className = "gift-runtime-status";
  status.setAttribute("role", "status");
  const stage = globalThis.document.createElement("section");
  stage.className = "gift-runtime-stage";
  stage.tabIndex = -1;
  const navigation = globalThis.document.createElement("nav");
  navigation.className = "gift-runtime-navigation";
  setAttr(navigation, "aria-label", message("gift.player.scenes"));
  const progress = globalThis.document.createElement("progress");
  progress.className = "gift-runtime-progress";
  setAttr(progress, "aria-label", message("gift.player.progressLabel"));
  const lifetime = new AbortController();
  const pageNavigation=globalThis.document.createElement('nav');pageNavigation.className='gift-page-navigation';pageNavigation.hidden=true;
  const pagePrevious=globalThis.document.createElement('button'),pageNext=globalThis.document.createElement('button'),pagePosition=globalThis.document.createElement('span');
  pagePrevious.type=pageNext.type='button';pagePrevious.textContent='‹';pageNext.textContent='›';
  setAttr(pagePrevious,'aria-label',message('gift.page.previous'));setAttr(pageNext,'aria-label',message('gift.page.next'));
  pagePosition.setAttribute('role','status');pageNavigation.append(pagePrevious,pagePosition,pageNext);
  let turnPage=()=>false,relayout=()=>{},refreshPageCopy=()=>{};
  pagePrevious.addEventListener('click',()=>turnPage(-1),{signal:lifetime.signal});pageNext.addEventListener('click',()=>turnPage(1),{signal:lifetime.signal});
  const audio=createSoundPlayer({assetUrl,onError:error=>setText(status,message(error?.code==='AUDIO_UNSUPPORTED'?'sfx.unsupportedPlayback':'sfx.playError'))});
  const hasSound=document.elements.some(e=>e.sound);
  const soundControl=globalThis.document.createElement('button');
  soundControl.type='button';soundControl.className='gift-sound-control';soundControl.dataset.soundControl='';
  const updateSound=()=>{setText(soundControl,message(audio.enabled?'sfx.mute':'sfx.enable'));soundControl.setAttribute('aria-pressed',String(audio.enabled));};
  function prepareSceneSound(){
    if(!audio.enabled||!sceneController||globalThis.document.hidden)return;
    const scene=document.scenes.find(s=>s.id===activeSceneId);
    for(const model of document.elements.filter(e=>scene.elementIds.includes(e.id)&&e.visible!==false&&e.sound&&e.type!=='sound-button'))void audio.prepare(model.sound,{signal:sceneController.signal});
  }
  soundControl.addEventListener('click',()=>{audio.setEnabled(!audio.enabled);updateSound();prepareSceneSound();},{signal:lifetime.signal});updateSound();
  globalThis.document.addEventListener('visibilitychange',()=>{if(globalThis.document.hidden)audio.suspend();else prepareSceneSound();},{signal:lifetime.signal});
  globalThis.addEventListener('pagehide',()=>audio.suspend(),{signal:lifetime.signal});
  const sceneNavigation = mode === 'preview' ? createSceneNavigation(navigation, progress, {
    compact:true,
    onSelect: id => requestScene(id,undefined,{focus:false}),
    signal: lifetime.signal,
  }) : null;
  const preference = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
  let motionOff = false, resumeCelebrations = () => {}, resumeElements = () => {};
  const motion = createMotion(() => !preference.matches && !motionOff);
  const motionControl = globalThis.document.createElement("button");
  motionControl.type = "button";
  motionControl.className = "gift-motion-control";
  setText(motionControl, message("gift.player.motion"));
  const toolbar = globalThis.document.createElement("div");
  toolbar.className = "gift-motion-toolbar";
  const skip = globalThis.document.createElement("button");
  skip.type = "button";
  skip.className = "gift-typewriter-skip";
  skip.hidden = true;
  setText(skip, message("gift.player.skipTyping"));
  const typewriters = new Set();
  skip.addEventListener("click", () => typewriters.forEach(finish => finish()), { signal: lifetime.signal });
  toolbar.append(motionControl, skip);
  const drivePlayback=driveDocument||isGardenDocument(document);
  let soundtrackPlayback = null;
  stage.addEventListener('play',event=>{if(event.target.tagName==='VIDEO'&&event.target.closest('.gift-local-video')){audio.stop();soundtrackPlayback?.pause();}},{capture:true,signal:lifetime.signal});
  if (document.soundtrack) {
    toolbar.classList.add('gift-motion-toolbar--music');
    const musicGroup = globalThis.document.createElement('div');
    musicGroup.className = 'gift-soundtrack-control';
    const musicButton = globalThis.document.createElement('button');
    musicButton.type = 'button';
    musicButton.className = 'gift-soundtrack-button';
    musicButton.setAttribute('aria-pressed', 'false');
    const musicVolumeLabel = globalThis.document.createElement('label');
    musicVolumeLabel.className = 'gift-soundtrack-volume-label';
    const musicVolumeTitle = globalThis.document.createElement('span');
    setText(musicVolumeTitle, message('gift.music.volume'));
    const musicVolume = globalThis.document.createElement('input');
    musicVolume.className = 'gift-soundtrack-volume';
    musicVolume.type = 'range';
    musicVolume.min = '0';
    musicVolume.max = '100';
    musicVolume.step = '5';
    musicVolume.value = String(Math.round(document.soundtrack.volume * 100));
    const musicVolumeReadout = globalThis.document.createElement('output');
    musicVolumeReadout.className = 'gift-soundtrack-volume-value';
    setText(musicVolumeReadout, `${musicVolume.value}%`);
    musicVolumeLabel.append(musicVolumeTitle, musicVolume, musicVolumeReadout);
    const musicStatus = globalThis.document.createElement('span');
    musicStatus.className = 'gift-soundtrack-status';
    musicStatus.setAttribute('role', 'status');
    const syncMusic = ({ playing, error = false }) => {
      if(drivePlayback)shell.dataset.driveMusic=playing?'playing':'paused';
      musicButton.setAttribute('aria-pressed', String(playing));
      setText(musicButton, message(playing ? 'gift.music.pause' : 'gift.music.play'));
      setText(musicStatus, error ? message('gift.music.error') : message('gift.music.optIn'));
    };
    soundtrackPlayback = createSoundtrackPlayback(document.soundtrack, { onState: syncMusic });
    syncMusic({ playing: false });
    musicButton.addEventListener('click', () => { audio.stop(); void soundtrackPlayback.toggle(); }, { signal: lifetime.signal });
    musicVolume.addEventListener('input', () => {
      const percent = Number(musicVolume.value);
      if (!Number.isFinite(percent)) return;
      if (soundtrackPlayback.setVolume(percent / 100)) setText(musicVolumeReadout, `${percent}%`);
    }, { signal: lifetime.signal });
    globalThis.document.addEventListener('visibilitychange', () => {
      if (globalThis.document.hidden) soundtrackPlayback.pause();
    }, { signal: lifetime.signal });
    musicGroup.append(musicButton, musicVolumeLabel, musicStatus);
    const track=soundtrackPlayback.track;
    if(track.artist){
      const credit=globalThis.document.createElement('small');credit.className='gift-music-credit';
      credit.append(`${track.originalTitle} — ${track.artist} - `);
      const license=globalThis.document.createElement('a');license.href=track.licenseUrl||'https://creativecommons.org/publicdomain/zero/1.0/';license.target='_blank';license.rel='noopener noreferrer';license.textContent=track.license;credit.append(license,` - `);
      const source=globalThis.document.createElement('a');source.href=track.sourceUrl;source.target='_blank';source.rel='noopener noreferrer';setText(source,message('editor.music.source'));credit.append(source);musicGroup.append(credit);
      const changes=globalThis.document.createElement('span');setText(changes,message('musicLibrary.mediaChanges'));credit.append(' - ',changes);
    }
    if(driveDocument){
      const options=globalThis.document.createElement('details');options.className='gift-drive-music-options';
      const summary=globalThis.document.createElement('summary');setText(summary,message('drive.audioOptions'));options.append(summary);
      for(const child of [...musicGroup.children])if(child!==musicButton)options.append(child);
      musicGroup.append(options);
    }
    toolbar.append(musicGroup);
  }
  const updateMotionControl = () => {
    shell.dataset.motion=motion.enabled()?"on":"off";
    motionControl.setAttribute("aria-pressed", String(!motion.enabled()));
    motionControl.disabled = preference.matches;
    if (!motion.enabled()) motion.cancel();
    else {resumeCelebrations();resumeElements();}
  };
  motionControl.addEventListener("click", () => {
    motionOff = !motionOff;
    updateMotionControl();
  }, {signal:lifetime.signal});
  preference.addEventListener("change", updateMotionControl, {signal:lifetime.signal});
  updateMotionControl();
  const syncVisibility=()=>{shell.dataset.visibility=globalThis.document.hidden?'hidden':'visible';if(globalThis.document.hidden)motion.pause();else motion.resume();};
  globalThis.document.addEventListener('visibilitychange',syncVisibility,{signal:lifetime.signal});syncVisibility();
  if (mode === 'preview') shell.append(marker, stage, progress, navigation, status);
  else shell.append(stage, status);
  stage.after(pageNavigation);
  if (hasSound) shell.insertBefore(soundControl,stage);
  if (document.opening3d || document.senderWrap || document.soundtrack || document.scenes.some(scene => signatureOpening(document, scene)) || (document.schemaVersion >= 2 && (document.scenes.some(scene => scene.effects) || document.elements.some(element => element.effects || element.motions || dimensionalObject(element.props||{}) || tactilePaper(element.props||{})))))
    shell.insertBefore(toolbar, stage);
  root.replaceChildren(shell);
  const recipientPreferences=recipientContainer?.querySelector(':scope > .recipient-preferences');
  const chromeNodes=[...shell.children].filter(child=>child!==stage);
  if(recipientPreferences)chromeNodes.push(recipientPreferences);
  const syncPlayerChrome=()=>{
    if(disposed)return;
    let height=0;
    for(const child of chromeNodes){
      const css=globalThis.getComputedStyle(child);
      if(css.display==='none'||['absolute','fixed'].includes(css.position))continue;
      height+=child.getBoundingClientRect().height+(parseFloat(css.marginTop)||0)+(parseFloat(css.marginBottom)||0);
    }
    const value=`${Math.ceil(height)}px`;
    if(root.style.getPropertyValue('--gift-player-chrome')!==value)root.style.setProperty('--gift-player-chrome',value);
    if(recipientContainer)recipientContainer.style.setProperty('--gift-player-chrome',value);
  };
  const chromeObserver=globalThis.ResizeObserver?new ResizeObserver(syncPlayerChrome):null;
  for(const child of chromeNodes)chromeObserver?.observe(child);
  globalThis.addEventListener('resize',()=>relayout(),{signal:lifetime.signal});
  const viewport = globalThis.visualViewport;
  const syncViewport = () => {
    if (recipientPage && viewport?.scale === 1) {
      globalThis.document.body.style.setProperty('--recipient-viewport-height', `${viewport.height}px`);
    }
    relayout();
  };
  viewport?.addEventListener('resize', syncViewport, {signal:lifetime.signal});
  syncViewport();
  if (recipientPage) {
    root.addEventListener('load', () => relayout(), {capture: true, signal: lifetime.signal});
    globalThis.document.fonts?.addEventListener('loadingdone', () => relayout(), {signal: lifetime.signal});
  }
  globalThis.visualViewport?.addEventListener('scroll',()=>relayout(),{signal:lifetime.signal});
  const size = document.artboard.baseSize;
  const envelope = document.senderWrap && !effectPreview
    ? mountSenderEnvelope(shell, stage, { motion, signal: lifetime.signal, coverIllustration: () => coverIllustration(document), onRead: () => render() })
    : null;
  envelope?.update(document.senderWrap, displayRecipient(document));
  let sceneContent, studioBurst, invitationPlayer;
  const replyDrafts = new Map();
  function syncSceneCopy(id = activeSceneId) {
    const scene = document.scenes.find(s => s.id === id);
    stage.setAttribute("aria-label", scene.name);
    sceneNavigation?.sync(document.scenes, id);
    setText(status, mode === 'preview' ? message("gift.player.scenePosition", {
      index: document.scenes.indexOf(scene) + 1, total: document.scenes.length, name: scene.name,
    }) : '');
  }
  const render = ({ focus = true,direction=1,transitionEnabled=focus } = {}) => {
    if (disposed) return;
    sceneController?.abort();
    if(drivePlayback){audio.stop();soundtrackPlayback?.pause();}
    const signal = (sceneController = new AbortController()).signal;
    prepareSceneSound();
    stage.inert = false;
    resizeObserver?.disconnect();
    const scene = document.scenes.find((s) => s.id === activeSceneId);
    recipientContainer?.style.setProperty('--recipient-scene-background', scene.background.color);
    if (letterSuite) recipientPage?.style.setProperty('--letter-scene-background', scene.background.color);
    const family = effectPreview?.family;
    const transition = ((!family && transitionEnabled) || family === "transition") ? scene.effects?.transition : null;
    let previous;
    if (transition && motion.enabled()) {
      previous = sceneContent || globalThis.document.createElement("div");
      previous.style.backgroundColor = stage.style.backgroundColor || scene.background.color;
      if (stage.offsetHeight) previous.style.height = `${stage.offsetHeight}px`;
      for (const child of previous.children) child.removeAttribute("data-runtime-element");
    }
    sceneContent = globalThis.document.createElement("div");
    sceneContent.className = "gift-scene-content";
    invitationPlayer = undefined;
    stage.replaceChildren(sceneContent);
    stage.scrollTop = 0;
    pageNavigation.hidden=true;
    stage.style.height='';
    stage.style.backgroundColor = scene.background.color;
    pageNavigation.hidden=true;
    applySurface(stage, scene.effects?.surface);
    const nodes = [];
    const opening = !family ? signatureOpening(document, scene) : null;
    const customOpening = !family && scene.id === document.entrySceneId && document.opening3d
      ? opening3dControl(document) : null;
    let firstContentPhoto = true;
    // Layer order changes stacking, while document order preserves reading and Tab.
    const presentation = scenePresentation(document, scene, invitation || document.invitation ? 'invitation' : 'greeting');
    const studioEnvelope = screenFit ? presentation.elements.find(e => e.props.stationeryConstruction === STUDIO_ENVELOPE_CONSTRUCTION) : null;
    const chapters = studioEnvelope?.props.stationeryOpen && !effectPreview && (invitation || document.invitation)
      ? invitationChapters(document) : [];
    stage.toggleAttribute('data-invitation-scroll', chapters.length > 0);
    shell.toggleAttribute('data-studio-envelope', Boolean(studioEnvelope));
    const atmosphere = studioEnvelope && studioAtmosphere(scene.background.studioAtmosphere);
    const backdrop = atmosphere ? scene.background : undefined;
    applyStudioBackdrop(stage, backdrop);
    applyStudioBackdrop(recipientPage, backdrop);
    if (!atmosphere || !studioEnvelope.props.stationeryOpen) {
      studioBurst?.abort();
      studioBurst = undefined;
    }
    const atmosphereHost = recipientPage || shell;
    let studioMotion;
    const hasFooter=presentation.elements.some(isSceneFooter);
    if(hasFooter)sceneContent.classList.add('has-scene-footer');
    const bodyViewport=globalThis.document.createElement('div'),bodyCanvas=globalThis.document.createElement('div');
    bodyViewport.className='gift-scene-body';bodyCanvas.className='gift-scene-body-content';
    bodyViewport.setAttribute('role','region');setAttr(bodyViewport,'aria-label',message('gift.runtime.scrollContent'));
    const readingScroll = document.responsive.sceneOverflow === 'reading-scroll';
    if (readingScroll) {
      bodyViewport.style.overflowY = 'auto';
      bodyViewport.dataset.readingScroll = '';
    }
    bodyViewport.append(bodyCanvas);sceneContent.append(bodyViewport);
    const makeLiveElement = (model, imagePriority, onAction) => {
      const node = renderElement(model, {
        document,
        invitation: invitation || publicInvitation(document, { allowPartial: true }),
        imagePriority,
        assetUrl,
        mode,
        replyAdapter,
        signal, motion,
        previewFamily: family,
        onSound: (sound, options) => {
          if (options?.explicit && sound.kind === 'audio') soundtrackPlayback?.pause();
          if (options?.explicit && invitationPlayer)
            for (const video of stage.querySelectorAll('.gift-local-video video')) video.pause();
          if (!letterSuite || model.type !== 'sound-button' || !model.props.optional) {
            void audio.play(sound, options);
            return;
          }
          const setPlaying = (playing) => {
            node.setAttribute('aria-pressed', String(playing));
            const title = playing ? message('stationery.stopAudio') : model.props.label;
            setText(node.querySelector('.gift-runtime-control-label'), title);
            setAttr(node, 'aria-label', title);
          };
          if (node.getAttribute('aria-pressed') === 'true') {
            audio.stop();
            setPlaying(false);
            return;
          }
          setPlaying(true);
          void audio.play(sound, { ...options, onEnded:() => setPlaying(false) }).then(ok => {
            if (!ok && !signal.aborted) setPlaying(false);
          });
        },
        onAction: (actions, react) => {
          const [action] = actions;
          const event = invitation || publicInvitation(document, { allowPartial: true });
          if (action?.type === 'openEventMap') {
            const url = eventMapUrl(event); if (url) globalThis.open(url, '_blank', 'noopener,noreferrer');
            return;
          }
          if (action?.type === 'saveEventCalendar') {
            const title = document.elements.find(e => e.id === 'hero-title')?.props.text || stage.getAttribute('aria-label');
            const data = eventCalendar(event, title);
            if (data) {
              const url = URL.createObjectURL(new Blob([data], { type: 'text/calendar' }));
              const link = globalThis.document.createElement('a'); link.href = url; link.download = 'momevia-invitation.ics'; link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            return;
          }
          onAction(action, react);
        },
      });
      if (letterSuite && model.type === 'sound-button' && model.props.optional) {
        node.setAttribute('aria-pressed','false');
        signal.addEventListener('abort', () => {
          if (node.getAttribute('aria-pressed') === 'true') audio.stop();
        }, { once:true });
      }
      return node;
    };
    for (const model of presentation.elements) {
      // Giữ minh họa in bên dưới khi người gửi để trống khung ảnh.
      if (stationery && model.type === 'image' && model.props.optional && !model.props.assetId) continue;
      const imagePriority = firstContentPhoto && model.type === "image" &&
        Boolean(model.props?.assetId) && model.accessibility?.decorative !== true;
      if (imagePriority) firstContentPhoto = false;
      const node = makeLiveElement(model, imagePriority, (action, react) => {
          if(isSceneFooter(model)&&action?.targetSceneId&&turnPage(sceneDirection(document.scenes,activeSceneId,action.targetSceneId)))return;
          if (studioMotion && !studioEnvelope.props.stationeryOpen &&
              action?.targetSceneId === studioEnvelope.actions?.[0]?.targetSceneId) {
            if (!stage.hasAttribute('data-studio-opening')) requestScene(action.targetSceneId, async intent => {
              stage.toggleAttribute('data-studio-opening', true);
              const preset = studioParticlePreset(atmosphere, studioMotion.nextScene?.effects?.ambience);
              if (preset && motion.enabled()) {
                studioBurst?.abort();
                studioBurst = new AbortController();
                playStudioBurst(atmosphereHost, atmosphere, preset, motion, AbortSignal.any([studioBurst.signal, lifetime.signal]));
              }
              try {
                await playStationeryEnvelope(studioMotion.envelope.node, motion, AbortSignal.any([intent, signal]), studioMotion);
              } finally {
                stage.removeAttribute('data-studio-opening');
              }
            });
            return;
          }
          const sourceEnvelope=model.props.preset===ENVELOPE_SOURCE_PRESET;
          // Âm thanh riêng của nút thay hiệu ứng phản hồi, trừ phong bì nguồn luôn tự diễn.
          const silentReact=model.sound&&!sourceEnvelope;
          if(action?.type==='replay'&&sourceEnvelope&&activeSceneId===document.entrySceneId){void react?.(signal);return;}
          if (action?.type === "replay") {
            if (envelope) reset();
            else requestScene(document.entrySceneId, silentReact ? undefined : react);
          }
          else if (action?.targetSceneId) {
            const stationery = model.type === 'button' && scene.id === document.entrySceneId && nodes.find(item =>
              item.model.props.preset === STATIONERY_ENVELOPE && !item.model.props.stationeryOpen &&
              item.model.actions?.[0]?.targetSceneId === action.targetSceneId);
            if (stationery) {
              requestScene(action.targetSceneId, intent => playStationeryEnvelope(stationery.node, motion, AbortSignal.any([intent, signal])));
              return;
            }
            const signature = opening?.controlId === model.id;
            const openChristmasBox = model.props.preset !== STATIONERY_ENVELOPE && christmasGift && mode === "public" && motion.enabled() &&
              scene.id === document.entrySceneId && action.targetSceneId !== scene.id &&
              (model.id === "open-gift" || model.type === "gift-box" || model.type === "envelope");
            const custom = customOpening?.id === model.id;
            const threeOpening = custom || (!envelope && signature && opening.kind === 'stationery-card' && threeKind);
            if (!threeOpening && !openChristmasBox && !signature) {
              requestScene(action.targetSceneId, silentReact ? undefined : react);
              return;
            }
            requestScene(action.targetSceneId, async intentSignal => {
              const active = AbortSignal.any([signal, intentSignal]);
              if (threeOpening && motion.enabled()) {
                const control = node.querySelector('button') || node;
                control.setAttribute('aria-disabled', 'true');
                const data = custom ? threeDesignData(document, document.opening3d, assetUrl)
                  : { kind: threeKind, illustration: coverIllustration(document) };
                const played = await playThreeOpening(control, data, { motion, signal: active });
                control.removeAttribute('aria-disabled');
                if (played || active.aborted || !motion.enabled() || globalThis.document.hidden) return;
              }
              if (openChristmasBox && !envelope) await playGiftUnboxing(node, active);
              else if (signature) await playSignatureOpening(opening, nodes, motion, active);
              else if (!silentReact && !active.aborted) await react?.(intentSignal);
            });
          }
      });
      if (atmosphere && !studioEnvelope.props.stationeryOpen && model.props.textBinding === 'recipientName')
        node.classList.add('gift-studio-cover-addressee');
      node.style.zIndex = String(scene.elementIds.indexOf(model.id));
      nodes.push({ model, node });
      (isSceneFooter(model)?sceneContent:bodyCanvas).append(node);
      if (recipientPage && model.type === 'reply' && model.props.replyMode !== 'attendance' &&
          (replyAdapter?.canSend || replyAdapter?.author?.hasProof())) {
        const actions = globalThis.document.createElement('div');
        actions.className = 'recipient-reply-actions';
        root.after(actions);
        if (replyAdapter.canSend) {
          if (!replyDrafts.has(model.id)) replyDrafts.set(model.id, {});
          mountReplyComposer(node.querySelector('form'), actions, {
            signal, draft: replyDrafts.get(model.id), privacy: node.querySelector('.gift-runtime-reply-privacy'),
          });
        }
        replyAdapter.author?.mount(actions, { signal });
        signal.addEventListener('abort', () => actions.remove(), { once: true });
      }
    }
    if (studioEnvelope) {
      const envelope = nodes.find(({model}) => model.id === studioEnvelope.id);
      const pocket = createStudioPocket(envelope.node);
      const opened = studioEnvelope.props.stationeryOpen;
      const nextScene = !opened && document.scenes.find(s => s.id === studioEnvelope.actions?.[0]?.targetSceneId);
      const lifts = !nextScene ? [] : scenePresentation(document, nextScene, invitation || document.invitation ? 'invitation' : 'greeting').elements
        .filter(model => model.props.stationeryItem)
        .map(model => {
          const node = renderElement(model, { document, assetUrl, invitation, mode:'thumbnail', signal });
          node.removeAttribute('data-runtime-element');
          node.classList.add('gift-studio-envelope-lift');
          node.setAttribute('aria-hidden','true');
          node.style.zIndex = String(nextScene.elementIds.indexOf(model.id) + 2);
          bodyCanvas.append(node);
          return {model,node};
        });
      bodyCanvas.append(pocket);
      pocket.style.zIndex = String(scene.elementIds.length + 2);
      pocket.classList.toggle('is-cover', !opened);
      envelope.node.classList.toggle('has-studio-foreground', Boolean(opened));
      studioMotion = { envelope, pocket, lifts, nextScene };
    }
    if (chapters.length) {
      invitationPlayer = mountInvitationChapters({
        stage, hero:{ id:scene.id, node:sceneContent }, chapters, document, size, motion, signal,
        makeNode: model => makeLiveElement(model, false, action => {
          if (action?.targetSceneId) requestScene(action.targetSceneId);
        }),
        onNavigate: id => {
          syncSceneCopy(id);
          onSceneChange(id);
        },
      });
    }
    const actions = nodes.filter(({ node }) => node.matches('button.gift-runtime-control'));
    const syncReading = recipientPage && (!invitation || scene.id === document.entrySceneId)
      ? mountSceneReading(root, nodes, document, scene, signal) : null;
    const single = recipientPage && !hasFooter && actions.length === 1 ? actions[0] : null;
    const dockable = single && (single.model.type === 'button' && !single.model.props.preset ||
      single.node.querySelector(':scope > .gift-control-illustration:first-child + .gift-runtime-control-label:last-child'));
    let docked = false, measuredWidth = 0, measuredHeight = 0;
    let prose=null,pageIndex=0,layingOut=false;
    const layout = () => {
      if(layingOut)return;layingOut=true;
      try{
      if (disposed || sceneContent.hasAttribute('data-garden-opening') || (recipientPage && !root.getClientRects().length)) return;
      syncPlayerChrome();
      const stageTop=stage.getBoundingClientRect().top;
      const children=[...shell.children];
      const after=children.slice(children.indexOf(stage)+1).reduce((sum,e)=>{const css=globalThis.getComputedStyle(e);return css.position==='absolute'?sum:sum+e.getBoundingClientRect().height+(parseFloat(css.marginTop)||0)+(parseFloat(css.marginBottom)||0);},0);
      // The public shell ends above the safe area. Reserve the actual space
      // below the player, including margins, while keeping the tools in flow.
      let viewportHeight = globalThis.visualViewport?.height || globalThis.innerHeight;
      if (recipientPage && root.getClientRects().length) {
        const visibleRows = [...recipientContainer.children].filter(row => row.getClientRects().length);
        const last = visibleRows.at(-1);
        const below = last.getBoundingClientRect().bottom - root.getBoundingClientRect().bottom
          + (parseFloat(getComputedStyle(last).marginBottom) || 0);
        viewportHeight = recipientContainer.getBoundingClientRect().bottom - below
          - (parseFloat(getComputedStyle(recipientContainer).paddingBottom) || 0);
      }
      if (studioMotion) {
        const modal = root.closest('dialog[data-screen-fit]');
        const room = modal ? root.clientHeight - (stageTop - root.getBoundingClientRect().top) : viewportHeight - stageTop;
        const height = Math.max(240, Math.floor(room - after - (recipientPage ? 0 : 8)));
        layoutStudioEnvelope({stage,bodyCanvas,bodyViewport,nodes,size,height,atmosphere,...studioMotion});
        if (invitationPlayer) {
          sceneContent.style.height = bodyCanvas.style.height;
          bodyViewport.style.height = bodyCanvas.style.height;
        }
        return;
      }
      const fitted=fittedPage({width:stage.clientWidth,authoredWidth:size.width,authoredHeight:size.height,viewportHeight,stageTop,chromeAfter:after,bottomInset:recipientPage ? 0 : undefined});
      if (screenFit) {
        const modalHeight = root.closest('dialog[data-screen-fit]') ? root.clientHeight : 0;
        const remaining = modalHeight
          ? modalHeight - (stageTop - root.getBoundingClientRect().top) - after - 6
          : viewportHeight - (inlineTrial ? 0 : Math.max(0,stageTop)) - after - (recipientPage ? 0 : 10);
        fitted.height = Math.max(56, Math.min(size.height * Math.min(1,fitted.scale), Math.floor(remaining)));
      }
      const scale = screenFit ? Math.min(1, fitted.scale, fitted.height / size.height)
        : readingScroll ? Math.min(1, fitted.scale) : fitted.scale;
      const widthScale = screenFit ? Math.min(1, fitted.scale) : scale;
      const inset = readingScroll || screenFit ? Math.max(0, (stage.clientWidth - size.width * widthScale) / 2) : 0;
      if (readingScroll && !recipientPage) fitted.height = Math.min(size.height * scale, Math.max(fitted.height, viewportHeight * .7));
      const authoredFrame=sceneFrameLayout(presentation.elements,size,scale,widthScale);
      const delta=authoredFrame.height-fitted.height;
      const frame={...authoredFrame,height:fitted.height,bodyHeight:Math.max(32,authoredFrame.bodyHeight-delta),layouts:new Map([...authoredFrame.layouts].map(([id,l])=>[id,{...l,y:l.y-delta}]))};
      if (dockable && (measuredWidth !== stage.clientWidth || measuredHeight !== fitted.height || !matchMedia('(max-width: 900px)').matches)) {
        docked = false;
        measuredWidth = stage.clientWidth;
        measuredHeight = fitted.height;
      }
      if (dockable) {
        const parent = docked ? sceneContent : bodyCanvas;
        if (single.node.parentElement !== parent) {
          const focused = single.node === globalThis.document.activeElement;
          parent.append(single.node);
          if (focused) single.node.focus({ preventScroll: true });
        }
        if (docked) frame.bodyHeight = Math.max(0, frame.height - 56);
      }
      const bodyNodes=nodes.filter(item=>!isSceneFooter(item.model) && !(docked && item === single));
      bodyCanvas.style.zoom='1';bodyCanvas.style.left=`${inset}px`;
      stage.style.height=stage.style.minHeight=`${frame.height}px`;
      bodyViewport.style.height=`${frame.bodyHeight}px`;bodyCanvas.style.width=`${stage.clientWidth - 2 * inset}px`;
      // Intentional overlaps form a cohort. Preserve every position inside it;
      // only overflow beyond its original bottom pushes later disjoint cohorts.
      for (const { model, node } of nodes) {
        if(scene.flow)node.style.transitionProperty='none';
        applyLayout(node, model, size, { responsive: true, scale });
        if (letterSuite && node.matches('button.gift-runtime-control')) node.style.minHeight = Math.max(24, model.layout.height * scale) + 'px';
        if (model.type === "text") {
          node.style.fontSize = responsiveTextSize(model,scale);
          node.style.height = "auto";
          node.style.minHeight='0px';
          if (model.props.fitBox) fitCanvasText(node, model.layout.height * scale);
        }
        const contentSized = model.type === 'reply' || (model.type === 'interaction' && !supportsStationery(model.props));
        if (contentSized) node.style.minHeight = '0px';
        if (contentSized || (model.type === 'image' && model.props.caption)) node.style.height = 'auto';
        if(!isSceneFooter(model)&&['text','reply','interaction','button'].includes(model.type)&&!model.layout.rotation
          &&model.layout.x>=0&&model.layout.x<size.width)
          node.style.maxWidth=`${Math.max(0,bodyViewport.clientWidth-node.offsetLeft)}px`;
      }
      for(const {model,node}of nodes.filter(({model})=>isSceneFooter(model))){
        const box=frame.layouts.get(model.id);
        Object.assign(node.style,{left:`${box.x + inset}px`,top:`${box.y}px`,width:`${box.width}px`,height:`${box.height}px`,minHeight:`${box.height}px`,fontSize:responsiveControlSize(scale),lineHeight:'1.3',padding:'4px 8px'});
      }
      if (docked) {
        Object.assign(single.node.style, { left: '4px', top: (frame.height - 52) + 'px',
          width: (stage.clientWidth - 8) + 'px', maxWidth: 'none', height: '48px', minHeight: '48px' });
      }
      const finishBody=(end,minimum=frame.bodyHeight)=>{
        growReadingSurfaces(bodyNodes,scale);
        const measuredNodes = screenFit ? bodyNodes.flatMap(({model,node})=>
          model.accessibility?.decorative ? [] : [node, ...node.querySelectorAll('button,input,select,textarea')]
            .filter(element=>element.getClientRects().length > 0)) : [];
        const measureBottom = origin => Math.max(0,...measuredNodes.map(element=>element.getBoundingClientRect().bottom-origin));
        const measuredEnd = screenFit ? Math.max(end,measureBottom(bodyCanvas.getBoundingClientRect().top)) : end;
        const height=Math.max(minimum,measuredEnd+(screenFit ? 8 : 24));
        bodyCanvas.style.height=`${height}px`;
        if (readingScroll) {
          bodyViewport.tabIndex = height > frame.bodyHeight + 1 ? 0 : -1;
          return;
        }
        const fit=bodyFit({width:stage.clientWidth,height:frame.bodyHeight,contentHeight:height});
        const place = zoom => {
          bodyCanvas.style.zoom=String(zoom);
          if (gardenFrame) bodyCanvas.style.setProperty('--garden-touch-min', `${Math.ceil(44 / zoom)}px`);
          const left = screenFit ? (stage.clientWidth - (stage.clientWidth - 2 * inset) * zoom) / 2 : fit.left;
          bodyCanvas.style.left=`${left/zoom}px`;
        };
        bodyViewport.tabIndex=-1;bodyViewport.scrollTop=0;
        let zoom=fit.scale;
        place(zoom);
        // Some intrinsically sized widgets rewrap after CSS zoom. Measure the
        // actual final controls so the bottom row still fits in a short frame.
        if (screenFit) for (let pass=0;pass<3;pass++) {
          const boundary=bodyViewport.getBoundingClientRect();
          const renderedEnd=measureBottom(boundary.top);
          if (renderedEnd <= boundary.height - 1) break;
          zoom*=Math.max(.05,(boundary.height-4)/renderedEnd);
          place(zoom);
        }
        if (dockable && !docked && matchMedia('(max-width: 900px)').matches) {
          const bounds = single.node.getBoundingClientRect();
          // Leave room for fractional zoom and the end of the scene transition.
          if (bounds.width > 0 && bounds.height > 0 && Math.min(bounds.width, bounds.height) < 48) {
            docked = true;
            queueMicrotask(() => { if (!signal.aborted) layout(); });
          }
        }
      };
      if (scene.flow) {
        const heights = new Map(bodyNodes.filter(({model})=>model.type==='text').map(({model,node})=>[model.id,node.scrollHeight/scale]));
        const flow = stationeryFlow(scene, presentation.elements.filter(e=>!isSceneFooter(e)), heights);
        for (const { model, node } of bodyNodes) {
          const layout = flow.layouts.get(model.id);
          if (layout) applyLayout(node, { ...model, layout }, size, { responsive: true, scale });
          if (flow.surfaces.has(model.id)) applyStationerySurface(node,scale);
        }
        const top = (bodyCanvas||stage).getBoundingClientRect().top;
        const end = Math.max(0, ...bodyNodes.filter(({model})=>!model.accessibility.decorative).map(({node})=>node.getBoundingClientRect().bottom-top));
        finishBody(end,frame.bodyHeight+(screenFit?0:flow.growth*scale));
        return;
      }
      const { actualEnd } = reflowSceneNodes(bodyNodes, scale, bodyCanvas.getBoundingClientRect().top);
      finishBody(actualEnd);
      }finally{layingOut=false;if (!signal.aborted) syncReading?.();}
    };
    const textLimit = screenFit ? (globalThis.innerHeight <= 510 ? 140 : 220) : undefined;
    prose=pageChunks(nodes,textLimit);
    const showPart=()=>{typewriters.forEach(finish=>finish());for(const entry of prose.entries)entry.node.textContent=entry.pages[Math.min(pageIndex,entry.pages.length-1)];
      pageNavigation.hidden=prose.count<2;pagePrevious.disabled=pageIndex===0;pageNext.disabled=pageIndex===prose.count-1;
      setText(pagePosition,message('gift.page.position',{index:pageIndex+1,total:prose.count}));bodyViewport.scrollTop=0;layout();};
    turnPage=direction=>{if(prose.count<2||pageIndex+direction<0||pageIndex+direction>=prose.count)return false;pageIndex+=direction;showPart();return true;};
    refreshPageCopy=()=>{prose=pageChunks(nodes,textLimit);pageIndex=Math.min(pageIndex,prose.count-1);showPart();};
    relayout=layout;showPart();
    layout();
    const transitionDone = sceneTransition(stage, sceneContent, previous, transition, motion, signal,{direction});
    if (transitionDone) stage.inert = true;
    resumeCelebrations = () => {};
    if (!family || family === 'ambience') {
      const target = effectPreview?.celebrationId;
      const settings = target ? { [target]: scene.effects?.celebrations?.[target] } : scene.effects?.celebrations;
      const ambience = scene.effects?.ambience;
      const preset = !target && studioEnvelope?.props.stationeryOpen ? studioParticlePreset(atmosphere, ambience) : undefined;
      if (!preset && !target && ambience && !Object.hasOwn(settings || {}, ambience.id)) void playAmbience(stage, ambience, motion, signal);
      let stop = () => {};
      resumeCelebrations = () => {
        stop();
        if (signal.aborted || disposed) return;
        const stopCelebrations = playCelebrations(stage, settings, motion, signal);
        const stopFall = preset ? playStudioFall(atmosphereHost, atmosphere, preset, motion, signal) : () => {};
        stop = () => { stopFall(); stopCelebrations(); };
      };
      resumeCelebrations();
    }
    const loopRuns=new Map();
    const loopSignal=node=>{loopRuns.get(node)?.abort();const controller=new AbortController();loopRuns.set(node,controller);return AbortSignal.any([signal,controller.signal]);};
    resumeElements=()=>{for(const {node,model}of nodes)if((model.motions || model.effects?.emphasis?.definition?.animation.iterations==='infinite')&&!signal.aborted)void playElement(node,model,motion,loopSignal(node),'emphasis');};
    for (const {node,model} of nodes) {
      if (!family || (effectPreview.elementId === model.id && ["emphasis","entrance"].includes(family))) {
        const animate = () => {
          if (signal.aborted) return;
          const elementSignal=(model.motions || model.effects?.emphasis?.definition?.animation.iterations==='infinite')?loopSignal(node):signal;
          return playElement(node, model, motion, elementSignal, family, (finish, text) => {
            typewriters.add(finish);
            skip.hidden = false;
            return () => {
              typewriters.delete(finish);
              if (typewriters.size) return;
              if (!signal.aborted && globalThis.document.activeElement === skip) {
                text.tabIndex = -1;
                text.focus({ preventScroll: true });
              }
              skip.hidden = true;
            };
          });
        };
        if (transitionDone&&!isPaperTransition(builtinPreset(transition))) void transitionDone.then(animate);
        else void animate();
      }
      if (family === "reaction" && effectPreview.elementId === model.id && model.motions?.enabled!==false) {
        const control = node.matches("button") ? node : node.querySelector("button");
        if (control) {
          if (builtinPreset(model.effects?.reaction)?.id === "R04") control.click();
          else void playReaction(model.motions?control.querySelector('[data-motion-family="reaction"]')||control:control,model.effects?.reaction,motion,signal);
        }
      }
    }
    if (globalThis.ResizeObserver) {
      resizeObserver = new ResizeObserver(layout);
      if (recipientPage) {
        resizeObserver.observe(recipientContainer);
        for (const row of recipientContainer.children) if (row !== root) resizeObserver.observe(row);
      }
      resizeObserver.observe(stage);
      resizeObserver.observe(bodyViewport);
      for (const { node, model } of nodes)
        if (["text", "reply", "interaction"].includes(model.type) || (model.type === "image" && model.props.caption))
          resizeObserver.observe(node);
    }
    syncSceneCopy();
    onSceneChange(scene.id);
    const finish = () => {
      if (signal.aborted) return;
      stage.inert = false;
      if (focus) focusVisibleTarget(stage.querySelector("h1,h2,h3,h4,h5,h6") || stage, { reduce: !motion.enabled() });
    };
    if (transitionDone) void transitionDone.then(finish);
    else finish();
  };
  function requestScene(id, react, {focus=true}={}) {
    if (!document.scenes.some((s) => s.id === id) || disposed || envelope?.closed) return;
    if (invitationPlayer?.goTo(id,{focus})) return;
    audio.cancelPending();
    navigationIntent?.abort();
    const intent = navigationIntent = new AbortController();
    const commit = () => {
      if (intent.signal.aborted || navigationIntent !== intent || disposed) return;
      navigationIntent = null;
      const direction=sceneDirection(document.scenes,activeSceneId,id);
      activeSceneId = id;
      render({direction,focus,transitionEnabled:true});
    };
    const reaction = react?.(intent.signal);
    if (reaction) void reaction.then(commit);
    else commit();
  }
  const goToScene = id => requestScene(id);
  function reset() {
    if (!envelope) {
      goToScene(document.entrySceneId);
      return;
    }
    navigationIntent?.abort();
    sceneController?.abort();
    resizeObserver?.disconnect();
    audio.cancelPending();
    activeSceneId = document.entrySceneId;
    envelope.reset({ focus: true });
  }
  if (!envelope) render({ focus: false });
  return {
    reset,
    goToScene,
    updatePreviewCopy(localized) {
      if (disposed || mode !== "preview") return;
      document = localized;
      envelope?.update(document.senderWrap, displayRecipient(document));
      if (envelope?.closed) return;
      const elements = new Map(localized.elements.map(model => [model.id, model]));
      for (const node of stage.querySelectorAll("[data-runtime-element]")) {
        const model = elements.get(node.dataset.runtimeElement);
        if (model) updateElementCopy(node, model, localized);
      }
      syncSceneCopy(invitationPlayer?.active);
      invitationPlayer?.layout();
      refreshPageCopy();
    },
    get sceneId() {
      return invitationPlayer?.active || activeSceneId;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (recipientPage) globalThis.document.body.style.removeProperty('--recipient-viewport-height');
      applyStudioBackdrop(recipientPage);
      studioBurst?.abort();
      if (letterSuite) {
        recipientPage?.classList.remove('recipient-section--letter-suite');
        recipientPage?.style.removeProperty('--letter-scene-background');
      }
      if(driveDocument){recipientContainer?.classList.remove('recipient-shell-drive');recipientContainer?.closest('.recipient-section')?.classList.remove('recipient-section--drive');}
      if (gardenFrame) globalThis.document.documentElement.classList.remove('has-garden-gift');
      audio.dispose();
      lifetime.abort();
      soundtrackPlayback?.dispose();
      navigationIntent?.abort();
      sceneController?.abort();
      resizeObserver?.disconnect();
      chromeObserver?.disconnect();
      replyDrafts.clear();
      root.replaceChildren();
    },
  };
}
