import { listLocales, translate, type Syntax } from '../src/index.js';
import modern from '../examples/modern.ts?raw';
import sample from '../examples/sample.js?raw';

const EXAMPLES: Record<string, { code: string; syntax: Syntax }> = {
  sample: { code: sample, syntax: 'js' },
  modern: { code: modern, syntax: 'ts' },
};

const code = document.querySelector<HTMLTextAreaElement>('#code')!;
const localePicker = document.querySelector<HTMLSelectElement>('#locale')!;
const syntaxPicker = document.querySelector<HTMLSelectElement>('#syntax')!;
const output = document.querySelector<HTMLElement>('#output')!;
const status = document.querySelector<HTMLElement>('#status')!;
const copy = document.querySelector<HTMLButtonElement>('#copy')!;

for (const locale of listLocales()) {
  const option = document.createElement('option');
  option.value = locale.locale;
  option.textContent = `${locale.nativeName} — ${locale.locale}`;
  localePicker.append(option);
}

/**
 * Renders the translation as text nodes, marking up the backticked identifiers.
 *
 * Building the DOM rather than assigning innerHTML means pasted code can never
 * be interpreted as markup.
 */
function paint(text: string): void {
  output.textContent = '';
  for (const part of text.split(/(`[^`]*`)/)) {
    if (!part) continue;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
      const marked = document.createElement('code');
      marked.textContent = part.slice(1, -1);
      output.append(marked);
    } else {
      output.append(document.createTextNode(part));
    }
  }
}

function run(): void {
  const source = code.value;
  if (source.trim() === '') {
    paint('');
    status.textContent = 'Paste some code, or load an example.';
    status.removeAttribute('data-kind');
    return;
  }

  try {
    paint(
      translate(source, {
        locale: localePicker.value,
        syntax: syntaxPicker.value as Syntax,
      }),
    );
    const lines = source.split('\n').length;
    status.textContent = `${lines} ${lines === 1 ? 'line' : 'lines'} translated.`;
    status.removeAttribute('data-kind');
  } catch (error) {
    status.textContent = (error as Error).message;
    status.dataset.kind = 'error';
  }
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-example]')) {
  button.addEventListener('click', () => {
    const example = EXAMPLES[button.dataset.example!];
    if (!example) return;
    code.value = example.code;
    syntaxPicker.value = example.syntax;
    run();
  });
}

copy.addEventListener('click', async () => {
  await navigator.clipboard.writeText(output.textContent ?? '');
  copy.textContent = 'Copied';
  setTimeout(() => {
    copy.textContent = 'Copy';
  }, 1200);
});

code.addEventListener('input', run);
localePicker.addEventListener('change', run);
syntaxPicker.addEventListener('change', run);

code.value = EXAMPLES.sample!.code;
syntaxPicker.value = 'js';
run();
