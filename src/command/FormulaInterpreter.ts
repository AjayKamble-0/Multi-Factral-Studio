/**
 * Restricted Complex-Number Mathematical Formula Interpreter
 *
 * Parses and evaluates recurrence equations such as:
 *   z = z^2 + c
 *   z = z^3 + c
 *   z = sin(z) + c
 *   z = cos(z^2) + c
 *   z = z^2 + c + a
 *
 * Executes strictly inside a custom AST evaluator (never uses eval or Function).
 */

export interface ComplexValue {
  re: number;
  im: number;
}

export type FormulaAST =
  | { kind: 'number'; value: ComplexValue }
  | { kind: 'variable'; name: 'z' | 'c' | 'a' }
  | { kind: 'unary'; op: '-'; arg: FormulaAST }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: FormulaAST; right: FormulaAST }
  | { kind: 'call'; fn: SupportedFunction; arg: FormulaAST };

export type SupportedFunction =
  | 'sin'
  | 'cos'
  | 'tan'
  | 'exp'
  | 'log'
  | 'sqrt'
  | 'abs'
  | 'conj'
  | 're'
  | 'im';

export interface ParsedFormula {
  raw: string;
  normalized: string;
  target: 'z';
  ast: FormulaAST;
  usedVariables: Array<'z' | 'c' | 'a'>;
}

export type FormulaParseResult =
  | { ok: true; formula: ParsedFormula }
  | { ok: false; error: string; position?: number };

const SUPPORTED_FUNCTIONS = new Set<SupportedFunction>([
  'sin',
  'cos',
  'tan',
  'exp',
  'log',
  'sqrt',
  'abs',
  'conj',
  're',
  'im',
]);

type Token =
  | { type: 'number'; value: number; pos: number }
  | { type: 'ident'; value: string; pos: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^'; pos: number }
  | { type: 'lparen'; pos: number }
  | { type: 'rparen'; pos: number }
  | { type: 'eq'; pos: number };

function tokenize(input: string): { ok: true; tokens: Token[] } | { ok: false; error: string; pos: number } {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      const start = i;
      let dotCount = ch === '.' ? 1 : 0;
      i++;
      while (i < input.length) {
        const c = input[i];
        if (c >= '0' && c <= '9') {
          i++;
        } else if (c === '.') {
          dotCount++;
          if (dotCount > 1) {
            return { ok: false, error: `Invalid number literal near position ${start + 1}`, pos: start };
          }
          i++;
        } else {
          break;
        }
      }
      const num = Number(input.slice(start, i));
      if (!Number.isFinite(num)) {
        return { ok: false, error: `Invalid numeric value at position ${start + 1}`, pos: start };
      }
      tokens.push({ type: 'number', value: num, pos: start });
      continue;
    }

    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      const start = i;
      i++;
      while (i < input.length) {
        const c = input[i];
        if (
          (c >= 'a' && c <= 'z') ||
          (c >= 'A' && c <= 'Z') ||
          (c >= '0' && c <= '9') ||
          c === '_'
        ) {
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'ident', value: input.slice(start, i).toLowerCase(), pos: start });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch, pos: i });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', pos: i });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen', pos: i });
      i++;
      continue;
    }

    if (ch === '=') {
      tokens.push({ type: 'eq', pos: i });
      i++;
      continue;
    }

    return {
      ok: false,
      error: `Unsupported character "${ch}" at position ${i + 1}`,
      pos: i,
    };
  }

  return { ok: true, tokens };
}

class Parser {
  private readonly tokens: Token[];
  private pos = 0;
  readonly usedVars = new Set<'z' | 'c' | 'a'>();

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  consume(): Token | undefined {
    return this.tokens[this.pos++];
  }

  parseExpression(): FormulaAST {
    return this.parseAddSub();
  }

  private parseAddSub(): FormulaAST {
    let left = this.parseMulDiv();
    while (true) {
      const t = this.peek();
      if (t && t.type === 'op' && (t.value === '+' || t.value === '-')) {
        this.consume();
        const right = this.parseMulDiv();
        left = { kind: 'binary', op: t.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): FormulaAST {
    let left = this.parsePower();
    while (true) {
      const t = this.peek();
      if (t && t.type === 'op' && (t.value === '*' || t.value === '/')) {
        this.consume();
        const right = this.parsePower();
        left = { kind: 'binary', op: t.value, left, right };
      } else if (t && (t.type === 'ident' || t.type === 'lparen')) {
        // Implicit multiplication, e.g. 2z or 0.5(z + c) or 2i
        const right = this.parsePower();
        left = { kind: 'binary', op: '*', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parsePower(): FormulaAST {
    const base = this.parseUnary();
    const t = this.peek();
    if (t && t.type === 'op' && t.value === '^') {
      this.consume();
      const exponent = this.parsePower(); // right-associative
      return { kind: 'binary', op: '^', left: base, right: exponent };
    }
    return base;
  }

  private parseUnary(): FormulaAST {
    const t = this.peek();
    if (t && t.type === 'op' && t.value === '-') {
      this.consume();
      return { kind: 'unary', op: '-', arg: this.parseUnary() };
    }
    if (t && t.type === 'op' && t.value === '+') {
      this.consume();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): FormulaAST {
    const t = this.peek();
    if (!t) {
      throw new Error('Unexpected end of formula expression.');
    }

    if (t.type === 'number') {
      this.consume();
      return { kind: 'number', value: { re: t.value, im: 0 } };
    }

    if (t.type === 'lparen') {
      this.consume();
      const inner = this.parseExpression();
      const close = this.consume();
      if (!close || close.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")".');
      }
      return inner;
    }

    if (t.type === 'ident') {
      this.consume();
      const name = t.value;

      // Function call
      if (this.peek()?.type === 'lparen') {
        if (!SUPPORTED_FUNCTIONS.has(name as SupportedFunction)) {
          throw new Error(
            `Unsupported function "${name}()". Supported: ${Array.from(SUPPORTED_FUNCTIONS).join(', ')}.`,
          );
        }
        this.consume(); // '('
        const arg = this.parseExpression();
        const close = this.consume();
        if (!close || close.type !== 'rparen') {
          throw new Error(`Missing closing parenthesis ")" after ${name}(...).`);
        }
        return { kind: 'call', fn: name as SupportedFunction, arg };
      }

      if (name === 'z' || name === 'c' || name === 'a') {
        this.usedVars.add(name);
        return { kind: 'variable', name };
      }

      if (name === 'i') {
        return { kind: 'number', value: { re: 0, im: 1 } };
      }
      if (name === 'pi') {
        return { kind: 'number', value: { re: Math.PI, im: 0 } };
      }
      if (name === 'e') {
        return { kind: 'number', value: { re: Math.E, im: 0 } };
      }

      throw new Error(
        `Unknown identifier "${name}". Allowed variables: z, c, a; constants: i, pi, e.`,
      );
    }

    throw new Error(`Unexpected token at position ${t.pos + 1}.`);
  }
}

export function parseFormula(rawInput: string): FormulaParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Formula cannot be empty. Example: z = z^2 + c' };
  }

  const tokRes = tokenize(trimmed);
  if (!tokRes.ok) {
    return { ok: false, error: tokRes.error, position: tokRes.pos };
  }

  let tokens = tokRes.tokens;
  const eqIdx = tokens.findIndex((t) => t.type === 'eq');

  if (eqIdx !== -1) {
    if (eqIdx !== 1 || tokens[0].type !== 'ident' || tokens[0].value !== 'z') {
      return {
        ok: false,
        error: 'Assignment left-hand side must be "z =" (for example: z = z^2 + c).',
      };
    }
    tokens = tokens.slice(2);
    if (tokens.length === 0) {
      return { ok: false, error: 'Missing expression after "z =".' };
    }
  }

  if (tokens.some((t) => t.type === 'eq')) {
    return { ok: false, error: 'Multiple "=" signs are not allowed in a single formula.' };
  }

  try {
    const parser = new Parser(tokens);
    const ast = parser.parseExpression();
    if (parser.peek() !== undefined) {
      const leftover = parser.peek()!;
      return {
        ok: false,
        error: `Unexpected syntax near position ${leftover.pos + 1}.`,
        position: leftover.pos,
      };
    }

    const rhsText = trimmed.includes('=') ? trimmed.split('=').slice(1).join('=').trim() : trimmed;
    return {
      ok: true,
      formula: {
        raw: trimmed,
        normalized: `z = ${rhsText}`,
        target: 'z',
        ast,
        usedVariables: Array.from(parser.usedVars),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid mathematical formula.',
    };
  }
}

// Complex arithmetic helpers for AST evaluation
function cPow(base: ComplexValue, exp: ComplexValue): ComplexValue {
  // Fast integer real exponent path
  if (exp.im === 0 && Number.isInteger(exp.re) && exp.re >= 0 && exp.re <= 16) {
    let resRe = 1;
    let resIm = 0;
    let bRe = base.re;
    let bIm = base.im;
    let e = exp.re;
    while (e > 0) {
      if ((e & 1) === 1) {
        const nr = resRe * bRe - resIm * bIm;
        const ni = resRe * bIm + resIm * bRe;
        resRe = nr;
        resIm = ni;
      }
      e >>= 1;
      if (e > 0) {
        const nr = bRe * bRe - bIm * bIm;
        const ni = 2 * bRe * bIm;
        bRe = nr;
        bIm = ni;
      }
    }
    return { re: resRe, im: resIm };
  }

  const r = Math.hypot(base.re, base.im);
  if (r === 0) {
    return exp.re > 0 ? { re: 0, im: 0 } : { re: NaN, im: NaN };
  }
  const theta = Math.atan2(base.im, base.re);
  const logR = Math.log(r);
  const mag = Math.exp(exp.re * logR - exp.im * theta);
  const ang = exp.re * theta + exp.im * logR;
  return { re: mag * Math.cos(ang), im: mag * Math.sin(ang) };
}

function cSin(z: ComplexValue): ComplexValue {
  return {
    re: Math.sin(z.re) * Math.cosh(z.im),
    im: Math.cos(z.re) * Math.sinh(z.im),
  };
}

function cCos(z: ComplexValue): ComplexValue {
  return {
    re: Math.cos(z.re) * Math.cosh(z.im),
    im: -Math.sin(z.re) * Math.sinh(z.im),
  };
}

function cTan(z: ComplexValue): ComplexValue {
  const s = cSin(z);
  const c = cCos(z);
  const denom = c.re * c.re + c.im * c.im;
  if (denom === 0) return { re: NaN, im: NaN };
  return {
    re: (s.re * c.re + s.im * c.im) / denom,
    im: (s.im * c.re - s.re * c.im) / denom,
  };
}

function cExp(z: ComplexValue): ComplexValue {
  const m = Math.exp(z.re);
  return { re: m * Math.cos(z.im), im: m * Math.sin(z.im) };
}

function cLog(z: ComplexValue): ComplexValue {
  const r = Math.hypot(z.re, z.im);
  if (r === 0) return { re: -Infinity, im: 0 };
  return { re: Math.log(r), im: Math.atan2(z.im, z.re) };
}

function cSqrt(z: ComplexValue): ComplexValue {
  const r = Math.hypot(z.re, z.im);
  if (r === 0) return { re: 0, im: 0 };
  const re = Math.sqrt(0.5 * (r + z.re));
  const imSign = z.im < 0 ? -1 : 1;
  const im = imSign * Math.sqrt(0.5 * Math.max(0, r - z.re));
  return { re, im };
}

export function evaluateFormulaAST(
  ast: FormulaAST,
  z: ComplexValue,
  c: ComplexValue,
  a: ComplexValue = { re: 0, im: 0 },
): ComplexValue {
  switch (ast.kind) {
    case 'number':
      return ast.value;
    case 'variable':
      if (ast.name === 'z') return z;
      if (ast.name === 'c') return c;
      return a;
    case 'unary': {
      const v = evaluateFormulaAST(ast.arg, z, c, a);
      return { re: -v.re, im: -v.im };
    }
    case 'binary': {
      const l = evaluateFormulaAST(ast.left, z, c, a);
      const r = evaluateFormulaAST(ast.right, z, c, a);
      switch (ast.op) {
        case '+':
          return { re: l.re + r.re, im: l.im + r.im };
        case '-':
          return { re: l.re - r.re, im: l.im - r.im };
        case '*':
          return { re: l.re * r.re - l.im * r.im, im: l.re * r.im + l.im * r.re };
        case '/': {
          const denom = r.re * r.re + r.im * r.im;
          if (denom === 0) return { re: NaN, im: NaN };
          return {
            re: (l.re * r.re + l.im * r.im) / denom,
            im: (l.im * r.re - l.re * r.im) / denom,
          };
        }
        case '^':
          return cPow(l, r);
      }
      break;
    }
    case 'call': {
      const v = evaluateFormulaAST(ast.arg, z, c, a);
      switch (ast.fn) {
        case 'sin':
          return cSin(v);
        case 'cos':
          return cCos(v);
        case 'tan':
          return cTan(v);
        case 'exp':
          return cExp(v);
        case 'log':
          return cLog(v);
        case 'sqrt':
          return cSqrt(v);
        case 'abs':
          return { re: Math.hypot(v.re, v.im), im: 0 };
        case 'conj':
          return { re: v.re, im: -v.im };
        case 're':
          return { re: v.re, im: 0 };
        case 'im':
          return { re: v.im, im: 0 };
      }
    }
  }
}

export const EXAMPLE_FORMULAS = [
  'z = z^2 + c',
  'z = z^3 + c',
  'z = sin(z) + c',
  'z = cos(z) + c',
  'z = z^2 + c + a',
  'z = conj(z)^2 + c',
];
