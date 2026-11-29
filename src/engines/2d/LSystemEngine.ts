/**
 * L-System Engine
 *
 * Implements Lindenmayer systems (L-systems) with string rewriting and
 * turtle-graphics interpretation.
 *
 * Supported turtle commands:
 *   F, G  — Move forward by stepLength and draw a line segment.
 *   f     — Move forward by stepLength without drawing.
 *   +     — Turn left by the specified angle.
 *   -     — Turn right by the specified angle.
 *   [     — Push current turtle state (position + heading) onto the stack.
 *   ]     — Pop and restore the most recently pushed turtle state.
 *
 * All other characters are silently ignored during interpretation but
 * participate in string rewriting.
 */

export interface LSystemRule {
  [key: string]: string;
}

export interface LSystemPreset {
  name: string;
  axiom: string;
  rules: LSystemRule;
  /** Turning angle in degrees. */
  angle: number;
  description: string;
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface TurtleState {
  x: number;
  y: number;
  /** Heading in radians (0 = +x, π/2 = +y). */
  angle: number;
}

export class LSystemEngine {
  /**
   * Expands an axiom string by applying production rules for the given
   * number of iterations (parallel rewriting — all rules applied simultaneously).
   *
   * @param axiom      - Initial string.
   * @param rules      - Production rules mapping single characters to replacement strings.
   * @param iterations - Number of rewriting iterations (clamped to 0–12).
   * @returns The expanded command string.
   */
  expand(axiom: string, rules: LSystemRule, iterations: number): string {
    const iters = Number.isFinite(iterations)
      ? Math.max(0, Math.min(Math.floor(iterations), 12))
      : 0;
    let current = axiom;

    for (let i = 0; i < iters; i++) {
      let next = '';
      for (const ch of current) {
        next += Object.hasOwn(rules, ch) ? rules[ch] : ch;
      }
      current = next;

      // Safety: bail if the string is excessively large (> 10M chars)
      if (current.length > 10_000_000) {
        break;
      }
    }

    return current;
  }

  /**
   * Interprets an expanded command string using turtle graphics and
   * returns the resulting line segments.
   *
   * @param commands   - The expanded L-system string.
   * @param angle      - Turn angle in degrees.
   * @param stepLength - Length of each forward step.
   * @returns Array of line segments {x1, y1, x2, y2}.
   */
  interpret(commands: string, angle: number, stepLength: number): Array<Segment> {
    if (!Number.isFinite(angle) || !Number.isFinite(stepLength)) return [];
    const segments: Segment[] = [];
    const stack: TurtleState[] = [];
    const angleRad = (angle * Math.PI) / 180;

    let state: TurtleState = { x: 0, y: 0, angle: Math.PI / 2 }; // Start heading up

    for (const ch of commands) {
      switch (ch) {
        case 'F':
        case 'G': {
          const nx = state.x + Math.cos(state.angle) * stepLength;
          const ny = state.y + Math.sin(state.angle) * stepLength;
          segments.push({ x1: state.x, y1: state.y, x2: nx, y2: ny });
          state.x = nx;
          state.y = ny;
          break;
        }
        case 'f': {
          state.x += Math.cos(state.angle) * stepLength;
          state.y += Math.sin(state.angle) * stepLength;
          break;
        }
        case '+': {
          // Turn left (counter-clockwise)
          state.angle += angleRad;
          break;
        }
        case '-': {
          // Turn right (clockwise)
          state.angle -= angleRad;
          break;
        }
        case '[': {
          stack.push({ ...state });
          break;
        }
        case ']': {
          const popped = stack.pop();
          if (popped) {
            state = popped;
          }
          break;
        }
        // All other characters are ignored during interpretation
      }
    }

    return segments;
  }

  /**
   * Returns a curated set of classic L-system presets.
   */
  getPresets(): LSystemPreset[] {
    return [
      {
        name: 'Koch Curve',
        axiom: 'F',
        rules: { F: 'F+F-F-F+F' },
        angle: 90,
        description:
          'The quadratic Koch curve. Each segment is replaced by a bump pattern, producing a fractal coastline with Hausdorff dimension 1.5.',
      },
      {
        name: 'Koch Snowflake',
        axiom: 'F--F--F',
        rules: { F: 'F+F--F+F' },
        angle: 60,
        description:
          'The classic Koch snowflake formed from an equilateral triangle with outward Koch construction on each side.',
      },
      {
        name: 'Dragon Curve',
        axiom: 'F',
        rules: { F: 'F+G', G: 'F-G' },
        angle: 90,
        description:
          'The Heighway dragon curve via L-system rewriting. Both F and G draw forward; + turns left, - turns right by 90°.',
      },
      {
        name: 'Sierpinski Triangle',
        axiom: 'F-G-G',
        rules: { F: 'F-G+F+G-F', G: 'GG' },
        angle: 120,
        description:
          'The Sierpiński triangle arrowhead curve. At sufficient depth, it fills the Sierpiński triangle gasket.',
      },
      {
        name: 'Plant',
        axiom: 'F',
        rules: { F: 'FF+[+F-F-F]-[-F+F+F]' },
        angle: 22.5,
        description:
          'A realistic branching plant structure using bracketed L-system branching. The angle of 22.5° produces natural-looking foliage.',
      },
      {
        name: 'Weed',
        axiom: 'F',
        rules: { F: 'F[+F]F[-F]F' },
        angle: 25.7,
        description:
          'A simple weed-like plant with alternating left and right branches at each step, producing dense herbaceous growth.',
      },
      {
        name: 'Hilbert Curve',
        axiom: 'A',
        rules: { A: '+BF-AFA-FB+', B: '-AF+BFB+FA-' },
        angle: 90,
        description:
          'The Hilbert space-filling curve. At each iteration the curve visits every cell of a 2^n × 2^n grid exactly once, approaching a continuous space-filling limit.',
      },
      {
        name: 'Gosper Curve',
        axiom: 'F',
        rules: { F: 'F+G++G-F--FF-G+', G: '-F+GG++G+F--F-G' },
        angle: 60,
        description:
          'The Gosper flowsnake curve, a space-filling curve based on hexagonal tiling. It tiles the plane with its reflected copy.',
      },
      {
        name: 'Penrose Tiling (Approx)',
        axiom: '[F]++[F]++[F]++[F]++[F]',
        rules: {
          F: 'G++F++++G----F----G++F',
          G: '-F++++G----F----G++++F-',
        },
        angle: 36,
        description:
          'An approximation of Penrose-like quasi-periodic tiling using an L-system with 36° turns. Produces intricate pentagonal symmetry patterns.',
      },
    ];
  }

  getName(): string {
    return 'L-System';
  }

  getDescription(): string {
    return (
      'Lindenmayer systems (L-systems) are parallel string-rewriting grammars ' +
      'that generate complex fractal curves and plant-like structures through ' +
      'iterative rule application and turtle-graphics interpretation. They were ' +
      'originally developed by Aristid Lindenmayer to model biological growth.'
    );
  }
}
