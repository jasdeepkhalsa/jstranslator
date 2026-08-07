import { readFileSync, realpathSync } from 'node:fs';
import { basename } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { UnknownLocaleError } from './catalog.js';
import { describe, translate } from './index.js';
import { listLocales } from './locales/index.js';

const USAGE = `jstranslator — read JavaScript and TypeScript in plain human language

Usage
  jstranslator <file> [options]
  cat file.js | jstranslator - [options]

Options
  -l, --locale <tag>   Dialect to translate into (default: en-GB)
  -i, --indent <text>  One level of indentation (default: two spaces)
      --json           Print the language-neutral phrase tree instead
      --syntax <kind>  Force js | jsx | ts | tsx instead of inferring it
      --locales        List the available dialects
  -h, --help           Show this help
`;

interface Options {
  file?: string;
  locale: string;
  indent?: string;
  json: boolean;
  syntax?: string;
  showLocales: boolean;
  showHelp: boolean;
}

export function parseArgs(argv: readonly string[]): Options {
  const options: Options = { locale: 'en-GB', json: false, showLocales: false, showHelp: false };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    switch (arg) {
      case '-l':
      case '--locale':
        options.locale = argv[(index += 1)] ?? options.locale;
        break;
      case '-i':
      case '--indent':
        options.indent = argv[(index += 1)] ?? options.indent;
        break;
      case '--syntax':
        options.syntax = argv[(index += 1)];
        break;
      case '--json':
        options.json = true;
        break;
      case '--locales':
        options.showLocales = true;
        break;
      case '-h':
      case '--help':
        options.showHelp = true;
        break;
      default:
        if (arg.startsWith('-') && arg !== '-') throw new Error(`Unknown option "${arg}"`);
        options.file ??= arg;
    }
  }

  return options;
}

function readInput(file: string): string {
  return file === '-' ? readFileSync(0, 'utf8') : readFileSync(file, 'utf8');
}

export function run(argv: readonly string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n\n${USAGE}`);
    return 2;
  }

  if (options.showHelp) {
    process.stdout.write(USAGE);
    return 0;
  }

  if (options.showLocales) {
    for (const locale of listLocales()) {
      const inherits = locale.extends ? ` (extends ${locale.extends})` : '';
      process.stdout.write(`${locale.locale.padEnd(12)} ${locale.nativeName}${inherits}\n`);
    }
    return 0;
  }

  if (!options.file) {
    process.stderr.write(USAGE);
    return 2;
  }

  let source: string;
  try {
    source = readInput(options.file);
  } catch {
    process.stderr.write(`Could not read "${options.file}"\n`);
    return 1;
  }

  const filename = options.file === '-' ? 'stdin.js' : basename(options.file);
  const parseOptions = {
    filename,
    ...(options.syntax ? { syntax: options.syntax as 'js' | 'jsx' | 'ts' | 'tsx' } : {}),
  };

  try {
    if (options.json) {
      process.stdout.write(`${JSON.stringify(describe(source, parseOptions), null, 2)}\n`);
      return 0;
    }

    const { errors } = describe(source, parseOptions);
    for (const error of errors) {
      process.stderr.write(`warning: recovered from ${error}\n`);
    }

    process.stdout.write(
      `${translate(source, {
        ...parseOptions,
        locale: options.locale,
        ...(options.indent ? { indent: options.indent } : {}),
      })}\n`,
    );
    return 0;
  } catch (error) {
    if (error instanceof UnknownLocaleError) {
      process.stderr.write(`${error.message}\n`);
      return 2;
    }
    process.stderr.write(`Could not translate "${options.file}": ${(error as Error).message}\n`);
    return 1;
  }
}

// Only self-executes as a program, so the functions above stay testable. realpath
// matters because npm installs the bin as a symlink, and argv[1] is that symlink.
if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  process.exitCode = run(process.argv.slice(2));
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  it('parses flags and the file argument', () => {
    const options = parseArgs(['a.ts', '--locale', 'sco', '--json']);
    expect(options).toMatchObject({ file: 'a.ts', locale: 'sco', json: true });
  });

  it('rejects unknown options', () => {
    expect(() => parseArgs(['--nope'])).toThrow(/Unknown option/);
  });
}
