/**
 * Dimension system: maps each dimension to its supported fractal algorithms
 * and the appropriate canvas component to render them.
 */

export type Dimension = '1d' | '2d' | '3d' | '4d' | 'nd';

export interface DimensionInfo {
  id: Dimension;
  label: string;
  shortLabel: string;
  description: string;
  algorithms: AlgorithmInfo[];
}

export interface AlgorithmInfo {
  id: string;
  name: string;
  description: string;
  category: 'escape_time' | 'ifs' | 'lsystem' | 'recursive' | 'iterative_map' | 'ray_march' | 'attractor' | 'quaternion' | 'nd_system';
  /** Which canvas component renders this algorithm */
  canvasType: 'fractal2d' | 'geometric2d' | 'canvas1d' | 'canvas3d' | 'canvas3d_attractor' | 'canvas4d' | 'canvasnd';
}

export const DIMENSIONS: DimensionInfo[] = [
  {
    id: '1d',
    label: '1D — One-Dimensional',
    shortLabel: '1D',
    description: 'Recursive patterns, iterative maps, and bifurcation diagrams',
    algorithms: [
      { id: 'cantor_set', name: 'Cantor Set', description: 'Recursive removal of middle thirds', category: 'recursive', canvasType: 'canvas1d' },
      { id: 'logistic_map', name: 'Logistic Map', description: 'Bifurcation diagram of x → rx(1−x)', category: 'iterative_map', canvasType: 'canvas1d' },
      { id: 'tent_map', name: 'Tent Map', description: 'Bifurcation of x → μ·min(x, 1−x)', category: 'iterative_map', canvasType: 'canvas1d' },
    ],
  },
  {
    id: '2d',
    label: '2D — Two-Dimensional',
    shortLabel: '2D',
    description: 'Escape-time fractals, IFS, L-systems, and geometric constructions',
    algorithms: [
      // Escape-time (use existing FractalCanvas with WebGL/Canvas2D)
      { id: 'mandelbrot', name: 'Mandelbrot Set', description: 'z = z² + c', category: 'escape_time', canvasType: 'fractal2d' },
      { id: 'julia', name: 'Julia Set', description: 'z = z² + c (fixed c)', category: 'escape_time', canvasType: 'fractal2d' },
      { id: 'burning_ship', name: 'Burning Ship', description: 'z = (|Re(z)| + i|Im(z)|)² + c', category: 'escape_time', canvasType: 'fractal2d' },
      { id: 'tricorn', name: 'Tricorn', description: 'z = conj(z)² + c', category: 'escape_time', canvasType: 'fractal2d' },
      // Geometric / IFS / L-System (use Canvas2DGeometric)
      { id: 'barnsley_fern', name: 'Barnsley Fern', description: 'Iterated Function System', category: 'ifs', canvasType: 'geometric2d' },
      { id: 'sierpinski_triangle', name: 'Sierpinski Triangle', description: 'Chaos game / recursive subdivision', category: 'recursive', canvasType: 'geometric2d' },
      { id: 'sierpinski_carpet', name: 'Sierpinski Carpet', description: 'Recursive square subdivision', category: 'recursive', canvasType: 'geometric2d' },
      { id: 'koch_snowflake', name: 'Koch Snowflake', description: 'Recursive edge subdivision', category: 'recursive', canvasType: 'geometric2d' },
      { id: 'dragon_curve', name: 'Dragon Curve', description: 'Fold-and-unfold fractal curve', category: 'recursive', canvasType: 'geometric2d' },
      { id: 'fractal_tree', name: 'Fractal Tree', description: 'Recursive binary branching', category: 'recursive', canvasType: 'geometric2d' },
      { id: 'lsystem', name: 'L-System', description: 'Lindenmayer system with turtle graphics', category: 'lsystem', canvasType: 'geometric2d' },
    ],
  },
  {
    id: '3d',
    label: '3D — Three-Dimensional',
    shortLabel: '3D',
    description: 'Ray-marched implicit surfaces, 3D geometry, and strange attractors',
    algorithms: [
      { id: 'mandelbulb', name: 'Mandelbulb', description: '3D Mandelbrot via triplex algebra', category: 'ray_march', canvasType: 'canvas3d' },
      { id: 'mandelbox', name: 'Mandelbox', description: 'Box fold + ball fold fractal', category: 'ray_march', canvasType: 'canvas3d' },
      { id: 'menger_sponge', name: 'Menger Sponge', description: 'Recursive cross subtraction', category: 'ray_march', canvasType: 'canvas3d' },
      { id: 'sierpinski_tetrahedron', name: 'Sierpinski Tetrahedron', description: '3D IFS tetrahedron', category: 'ray_march', canvasType: 'canvas3d' },
      { id: 'fractal_tree_3d', name: '3D Fractal Tree', description: 'Recursive 3D branching', category: 'ray_march', canvasType: 'canvas3d' },
      { id: 'strange_attractor', name: 'Strange Attractors', description: 'Lorenz, Rössler, Thomas, and more', category: 'attractor', canvasType: 'canvas3d_attractor' },
    ],
  },
  {
    id: '4d',
    label: '4D — Four-Dimensional',
    shortLabel: '4D',
    description: 'Quaternion Julia sets and 4D-to-3D cross-section slicing',
    algorithms: [
      { id: 'quaternion_julia', name: 'Quaternion Julia Set', description: 'q = q² + c in quaternion space, 3D slice at w', category: 'quaternion', canvasType: 'canvas4d' },
    ],
  },
  {
    id: 'nd',
    label: 'ND — N-Dimensional',
    shortLabel: 'ND',
    description: 'Generalized higher-dimensional hyperspherical Mandelbrot systems (2D cross-sections)',
    algorithms: [
      { id: 'nd_mandelbrot', name: 'N-D Mandelbrot', description: 'Hyperspherical Mandelbrot z^p + c in ℝ^N', category: 'nd_system', canvasType: 'canvasnd' },
    ],
  },
];

export function getDimension(id: Dimension): DimensionInfo {
  return DIMENSIONS.find((d) => d.id === id) || DIMENSIONS[1]; // default to 2D
}

export function getAlgorithm(dimensionId: Dimension, algorithmId: string): AlgorithmInfo | undefined {
  const dim = getDimension(dimensionId);
  return dim.algorithms.find((a) => a.id === algorithmId);
}

export function getDefaultAlgorithm(dimensionId: Dimension): AlgorithmInfo {
  const dim = getDimension(dimensionId);
  return dim.algorithms[0];
}
