import { attr, message, onLocaleChange, setText, t, text } from '../../core/i18n.js';
import { escapeHtml } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';

const limit = 160;
const themes = ['peach', 'mint', 'lavender'];
const sampleKey = 'home.steps.greeting';

export function renderLetterDemo(buttonLink) {
  const sample = t(sampleKey);
  return `<div class="mkt-example" data-home-letter data-letter-theme="peach" data-letter-side="message">
    <div class="mkt-example__editor">
      <h3>${icon('pencil', 17)} ${text('home.steps.editor')}</h3>
      <fieldset class="mkt-example__colors">
        <legend>${text('home.letter.color')}</legend>
        <div class="mkt-example__swatches">
          ${themes.map((theme, index) => `<label class="mkt-example__swatch" data-swatch="${theme}">
            <input class="visually-hidden" type="radio" name="home-letter-theme" value="${theme}" ${index === 0 ? 'checked' : ''}/>
            ${text(`home.letter.color.${theme}`)}
          </label>`).join('')}
        </div>
      </fieldset>
      <div class="mkt-example__field">
        <label for="home-letter-message">${text('home.letter.message')}</label>
        <textarea id="home-letter-message" data-letter-input rows="4" maxlength="${limit}" autocomplete="off"
          aria-describedby="home-letter-help" ${attr('placeholder', 'home.letter.placeholder')}>${escapeHtml(sample)}</textarea>
        <div class="mkt-example__field-footer">
          <button class="mkt-example__action" type="button" data-letter-reset>${icon('undo', 16)} ${text('home.letter.reset')}</button>
          <span data-letter-count>${text('home.letter.count', { current: sample.length, limit })}</span>
        </div>
        <p id="home-letter-help">${text('home.letter.help', { limit })}</p>
      </div>
    </div>
    <div class="mkt-example__recipient">
      <h3>${icon('gift', 17)} ${text('home.steps.gift')}</h3>
      <div class="mkt-example__stage" id="home-letter-card">
        <div class="mkt-example__postcard">
          <div class="mkt-example__face mkt-example__face--message" data-letter-message>
            <span>${text('home.steps.recipient')}</span>
            <p data-letter-preview>${text(sampleKey)}</p>
            <span class="mkt-example__signature" aria-hidden="true">${icon('heart', 17)}</span>
          </div>
          <div class="mkt-example__face mkt-example__face--cover" data-letter-cover aria-hidden="true">
            <span class="mkt-example__seal">${icon('heart', 26)}</span>
            <strong>${text('home.letter.cover')}</strong>
          </div>
        </div>
      </div>
      <button class="mkt-example__action mkt-example__flip" type="button" data-letter-flip aria-controls="home-letter-card">
        ${icon('redo', 17)}
        <span data-letter-show-cover>${text('home.letter.showCover')}</span>
        <span data-letter-show-message hidden>${text('home.letter.showMessage')}</span>
      </button>
    </div>
    <div class="mkt-example__footer">${buttonLink('/explore', text('home.letter.cta'), 'mkt-primary')}</div>
  </div>`;
}

export function mountLetterDemo(root, { signal }) {
  const demo = root.querySelector('[data-home-letter]');
  const input = demo.querySelector('[data-letter-input]');
  const preview = demo.querySelector('[data-letter-preview]');
  const count = demo.querySelector('[data-letter-count]');
  const cardMessage = demo.querySelector('[data-letter-message]');
  const cardCover = demo.querySelector('[data-letter-cover]');
  const flip = demo.querySelector('[data-letter-flip]');
  const showCover = flip.querySelector('[data-letter-show-cover]');
  const showMessage = flip.querySelector('[data-letter-show-message]');
  let usingSample = true;

  function renderMessage() {
    // Lời nhắn được hiển thị như văn bản và chỉ tồn tại trong bản xem thử.
    preview.textContent = input.value.trim() || t('home.letter.empty');
    setText(count, message('home.letter.count', { current: input.value.length, limit }));
  }

  function showCard(cover) {
    demo.dataset.letterSide = cover ? 'cover' : 'message';
    cardMessage.setAttribute('aria-hidden', String(cover));
    cardCover.setAttribute('aria-hidden', String(!cover));
    showCover.hidden = cover;
    showMessage.hidden = !cover;
  }

  function applyLocale() {
    if (usingSample) input.value = t(sampleKey);
    renderMessage();
  }

  input.addEventListener('input', () => {
    usingSample = false;
    showCard(false);
    renderMessage();
  }, { signal });
  for (const radio of demo.querySelectorAll('input[name="home-letter-theme"]')) {
    radio.addEventListener('change', () => { demo.dataset.letterTheme = radio.value; }, { signal });
  }
  demo.querySelector('[data-letter-reset]').addEventListener('click', () => {
    usingSample = true;
    showCard(false);
    applyLocale();
  }, { signal });
  flip.addEventListener('click', () => showCard(demo.dataset.letterSide === 'message'), { signal });

  const disposeLocale = onLocaleChange(applyLocale);
  signal.addEventListener('abort', disposeLocale, { once: true });
  applyLocale();
}
