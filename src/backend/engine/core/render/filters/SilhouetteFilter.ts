import { EngineFilter, rgb } from './shared';

const FRAGMENT = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;

uniform vec3 uColor;
uniform vec3 uRimColor;
uniform float uStrength;
uniform float uRim;
uniform vec2 uLightDir;

void main(void) {
  vec4 src = texture(uTexture, vTextureCoord);
  float alpha = src.a;
  vec3 base = alpha > 0.0 ? src.rgb / alpha : vec3(0.0);
  vec3 flatColor = mix(base, uColor, uStrength);

  // Контровой свет: пиксель внутри силуэта, а сосед в сторону света — пустой.
  vec2 offset = uLightDir * uInputSize.zw;
  float lit = texture(uTexture, vTextureCoord + offset).a;
  float lit2 = texture(uTexture, vTextureCoord + offset * 2.0).a;
  float rim = clamp(alpha - mix(lit, lit2, 0.5), 0.0, 1.0) * uRim;

  vec3 color = mix(flatColor, uRimColor, rim);
  finalColor = vec4(color * alpha, alpha);
}
`;

export interface SilhouetteOptions {
  color: number;
  rimColor: number;
  /** 0 — исходные цвета, 1 — полностью силуэт. */
  strength?: number;
  rim?: number;
  /** Направление на источник света в пикселях текстуры. */
  lightX?: number;
  lightY?: number;
}

/**
 * Силуэты в стиле BADLAND: всё содержимое слоя заливается одним тёмным
 * цветом, а края, обращённые к свету, получают тонкий контровой ободок.
 */
export class SilhouetteFilter extends EngineFilter<{
  uColor: { value: Float32Array; type: 'vec3<f32>' };
  uRimColor: { value: Float32Array; type: 'vec3<f32>' };
  uStrength: { value: number; type: 'f32' };
  uRim: { value: number; type: 'f32' };
  uLightDir: { value: Float32Array; type: 'vec2<f32>' };
}> {
  constructor(options: SilhouetteOptions) {
    super('engine-silhouette', FRAGMENT, {
      uColor: { value: rgb(options.color), type: 'vec3<f32>' },
      uRimColor: { value: rgb(options.rimColor), type: 'vec3<f32>' },
      uStrength: { value: options.strength ?? 0.92, type: 'f32' },
      uRim: { value: options.rim ?? 0.55, type: 'f32' },
      uLightDir: { value: new Float32Array([options.lightX ?? -1.2, options.lightY ?? -2]), type: 'vec2<f32>' },
    }, 4);
  }

  set color(value: number) {
    this.setColor('uColor', value);
  }

  set rimColor(value: number) {
    this.setColor('uRimColor', value);
  }

  set strength(value: number) {
    this.u.uStrength = value;
  }

  set rim(value: number) {
    this.u.uRim = value;
  }
}
