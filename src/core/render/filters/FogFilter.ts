import { EngineFilter, GLSL_NOISE, rgb } from './shared';

const FRAGMENT = /* glsl */ `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;

uniform vec3 uFogColor;
uniform float uDensity;
uniform float uHeightFog;
uniform float uNoise;
uniform float uVeil;
uniform float uTime;
uniform float uOctaves;
uniform vec2 uScroll;

${GLSL_NOISE}

void main(void) {
  vec4 src = texture(uTexture, vTextureCoord);
  // uv по области фильтра; слой получает filterArea = весь экран.
  vec2 uv = vTextureCoord * uInputSize.xy / uOutputFrame.zw;

  vec2 p = vec2(uv.x * 2.6 + uScroll.x + uTime * 0.018, uv.y * 1.7 + uScroll.y - uTime * 0.007);
  float n = fbm(p, uOctaves) - 0.5;
  float height = smoothstep(0.32, 1.0, uv.y);
  float fog = clamp(uDensity + height * uHeightFog + n * uNoise, 0.0, 1.0);

  vec3 base = src.a > 0.0 ? src.rgb / src.a : vec3(0.0);
  vec3 color = mix(base, uFogColor, fog);

  // Лёгкая дымка и над пустыми пикселями слоя — даёт глубину между планами.
  float veil = clamp((height * uHeightFog + n * uNoise) * uVeil, 0.0, 1.0) * (1.0 - src.a);
  finalColor = vec4(color * src.a + uFogColor * veil, src.a + veil);
}
`;

export interface FogOptions {
  color: number;
  /** Базовая доля тумана для слоя: дальние планы — больше. */
  density: number;
  heightFog?: number;
  noise?: number;
  veil?: number;
  octaves?: number;
}

/**
 * Атмосферный туман для слоя параллакса: смешивает пиксели слоя с цветом
 * тумана по глубине, высоте и анимированному fbm-шуму, который
 * сдвигается вместе с камерой (uScroll) — туман «висит» в мире.
 */
export class FogFilter extends EngineFilter<{
  uFogColor: { value: Float32Array; type: 'vec3<f32>' };
  uDensity: { value: number; type: 'f32' };
  uHeightFog: { value: number; type: 'f32' };
  uNoise: { value: number; type: 'f32' };
  uVeil: { value: number; type: 'f32' };
  uTime: { value: number; type: 'f32' };
  uOctaves: { value: number; type: 'f32' };
  uScroll: { value: Float32Array; type: 'vec2<f32>' };
}> {
  constructor(options: FogOptions) {
    super('engine-fog', FRAGMENT, {
      uFogColor: { value: rgb(options.color), type: 'vec3<f32>' },
      uDensity: { value: options.density, type: 'f32' },
      uHeightFog: { value: options.heightFog ?? 0.35, type: 'f32' },
      uNoise: { value: options.noise ?? 0.22, type: 'f32' },
      uVeil: { value: options.veil ?? 0.3, type: 'f32' },
      uTime: { value: 0, type: 'f32' },
      uOctaves: { value: options.octaves ?? 4, type: 'f32' },
      uScroll: { value: new Float32Array([0, 0]), type: 'vec2<f32>' },
    });
  }

  set time(seconds: number) {
    this.u.uTime = seconds;
  }

  set octaves(value: number) {
    this.u.uOctaves = value;
  }

  set color(value: number) {
    this.setColor('uFogColor', value);
  }

  /** Сдвиг шума в долях экрана: scroll * factor / viewWidth. */
  setScroll(x: number, y: number): void {
    this.u.uScroll[0] = x;
    this.u.uScroll[1] = y;
  }
}
