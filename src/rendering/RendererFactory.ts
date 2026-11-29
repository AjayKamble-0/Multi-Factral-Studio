import {
  type Canvas2DRendererOptions,
  type RendererInterface,
  RenderMode,
  type WebGLRendererOptions,
} from './types';
import { Canvas2DRenderer } from './Canvas2DRenderer';
import { WebGLRenderer } from './WebGLRenderer';

export interface RendererFactoryOptions {
  canvas2D?: Canvas2DRendererOptions;
  webGL?: WebGLRendererOptions;
  fallbackTo2DOnError?: boolean;
}

/**
 * Factory class to instantiate and configure renderers based on RenderMode.
 */
export class RendererFactory {
  /**
   * Tests whether the current environment supports WebGL.
   */
  public static isWebGLSupported(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const testCanvas = document.createElement('canvas');
      return !!(
        window.WebGLRenderingContext &&
        (testCanvas.getContext('webgl2') ||
         testCanvas.getContext('webgl') ||
         testCanvas.getContext('experimental-webgl'))
      );
    } catch {
      return false;
    }
  }

  /**
   * Creates a renderer matching the requested RenderMode.
   * If WebGL is requested but unsupported, falls back to Canvas2DRenderer.
   * If canvas is provided, it will be initialized immediately.
   */
  public static createRenderer(
    mode: RenderMode,
    canvas?: HTMLCanvasElement,
    options?: RendererFactoryOptions
  ): RendererInterface {
    let renderer: RendererInterface;

    if (mode === RenderMode.WebGL) {
      if (this.isWebGLSupported()) {
        renderer = new WebGLRenderer(options?.webGL);
      } else {
        console.warn('RendererFactory: WebGL not supported on this platform. Falling back to Canvas2D.');
        renderer = new Canvas2DRenderer(options?.canvas2D);
      }
    } else {
      renderer = new Canvas2DRenderer(options?.canvas2D);
    }

    if (canvas) {
      renderer.init(canvas);
    }

    return renderer;
  }
}
