package com.pablohorcajada.tablet;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

/**
 * Detector local de «Hey Lumi». Recibe audio mono de 16 kHz en bloques de 80 ms y devuelve la probabilidad
 * de que acabe de sonar la frase. No usa bibliotecas nativas para no atar la aplicación a una arquitectura.
 *
 * El audio pasa por un espectrograma mel, una red de representación del habla y un clasificador pequeño.
 * Todas las convoluciones temporales carecen de relleno, así que cada bloque solo calcula lo nuevo.
 */
final class WakeWordDetector {
    static final int SAMPLE_RATE = 16_000;
    static final int BLOCK_SAMPLES = 1_280;

    private static final int FFT = 512;
    private static final int HOP = 160;
    private static final int OVERLAP = 3 * HOP;
    private static final int MEL_BANDS = 32;
    private static final int FRAMES_PER_BLOCK = BLOCK_SAMPLES / HOP;
    private static final int EMBEDDING = 96;
    private static final int CONTEXT = 16;
    private static final double LOG_SCALE = 10 / Math.log(10);

    private final float[] window;
    private final float[] melWeights;
    private final int[] melFrom = new int[MEL_BANDS];
    private final int[] melTo = new int[MEL_BANDS];
    private final double[] cos = new double[FFT / 2];
    private final double[] sin = new double[FFT / 2];
    private final double[] real = new double[FFT];
    private final double[] imaginary = new double[FFT];
    private final float[] samples = new float[OVERLAP + BLOCK_SAMPLES];
    private final float[][] mel = new float[FRAMES_PER_BLOCK][MEL_BANDS];
    private final Layer[] layers;
    private final Classifier[] classifiers;
    private final float[] context = new float[CONTEXT * EMBEDDING];
    private int embeddings;

    WakeWordDetector(InputStream model) throws IOException {
        FloatBuffer data = read(model);
        window = take(data, FFT);
        melWeights = take(data, (FFT / 2 + 1) * MEL_BANDS);
        for (int band = 0; band < MEL_BANDS; band++) {
            melFrom[band] = FFT / 2 + 1;
            for (int bin = 0; bin <= FFT / 2; bin++) {
                if (melWeights[bin * MEL_BANDS + band] == 0) continue;
                melFrom[band] = Math.min(melFrom[band], bin);
                melTo[band] = bin + 1;
            }
        }
        for (int i = 0; i < FFT / 2; i++) {
            cos[i] = Math.cos(2 * Math.PI * i / FFT);
            sin[i] = Math.sin(2 * Math.PI * i / FFT);
        }
        float floor = data.get();
        layers = new Layer[] {
            new Convolution(data, 3, 3, 32, 1, 24, floor),
            new Convolution(data, 1, 3, 32, 24, 24, floor),
            new Convolution(data, 3, 1, 32, 24, 24, floor),
            new Pool(2, 32, 24),
            new Convolution(data, 1, 3, 16, 24, 48, floor),
            new Convolution(data, 3, 1, 16, 48, 48, floor),
            new Convolution(data, 1, 3, 16, 48, 48, floor),
            new Convolution(data, 3, 1, 16, 48, 48, floor),
            new Pool(1, 16, 48),
            new Convolution(data, 1, 3, 8, 48, 72, floor),
            new Convolution(data, 3, 1, 8, 72, 72, floor),
            new Convolution(data, 1, 3, 8, 72, 72, floor),
            new Convolution(data, 3, 1, 8, 72, 72, floor),
            new Pool(2, 8, 72),
            new Convolution(data, 1, 3, 4, 72, 96, floor),
            new Convolution(data, 3, 1, 4, 96, 96, floor),
            new Convolution(data, 1, 3, 4, 96, 96, floor),
            new Convolution(data, 3, 1, 4, 96, 96, floor),
            new Pool(1, 4, 96),
            new Convolution(data, 1, 3, 2, 96, 96, floor),
            new Convolution(data, 3, 1, 2, 96, 96, floor),
            new Convolution(data, 1, 3, 2, 96, 96, floor),
            new Convolution(data, 3, 1, 2, 96, 96, floor),
            new Pool(2, 2, 96),
            new Convolution(data, 3, 1, 1, 96, 96, Float.NaN),
        };
        classifiers = new Classifier[(int) data.get()];
        for (int i = 0; i < classifiers.length; i++) classifiers[i] = new Classifier(data);
        if (data.hasRemaining()) throw new IOException("El modelo de activación no tiene el tamaño esperado.");
    }

    /** Olvida el audio anterior. Hay que llamarlo al volver a abrir el micrófono. */
    void reset() {
        java.util.Arrays.fill(samples, 0);
        for (Layer layer : layers) layer.reset();
        embeddings = 0;
    }

    /** Devuelve 0 mientras no haya contexto suficiente (unos dos segundos después de empezar). */
    float accept(short[] block) {
        if (block.length != BLOCK_SAMPLES) throw new IllegalArgumentException("Cada bloque debe tener 80 ms de audio.");
        System.arraycopy(samples, BLOCK_SAMPLES, samples, 0, OVERLAP);
        for (int i = 0; i < BLOCK_SAMPLES; i++) samples[OVERLAP + i] = block[i];
        computeMel();
        boolean updated = false;
        for (float[] frame : mel) {
            float[] value = frame;
            for (int i = 0; i < layers.length && value != null; i++) value = layers[i].push(value);
            if (value == null) continue;
            System.arraycopy(context, EMBEDDING, context, 0, context.length - EMBEDDING);
            System.arraycopy(value, 0, context, context.length - EMBEDDING, EMBEDDING);
            if (embeddings < CONTEXT) embeddings++;
            updated = true;
        }
        if (!updated || embeddings < CONTEXT) return 0;
        float total = 0;
        for (Classifier classifier : classifiers) total += classifier.score(context);
        return total / classifiers.length;
    }

    private void computeMel() {
        float peak = Float.NEGATIVE_INFINITY;
        for (int frame = 0; frame < FRAMES_PER_BLOCK; frame++) {
            for (int i = 0; i < FFT; i++) {
                real[i] = samples[frame * HOP + i] * window[i];
                imaginary[i] = 0;
            }
            transform();
            for (int band = 0; band < MEL_BANDS; band++) {
                double energy = 0;
                for (int bin = melFrom[band]; bin < melTo[band]; bin++) {
                    energy += (real[bin] * real[bin] + imaginary[bin] * imaginary[bin]) * melWeights[bin * MEL_BANDS + band];
                }
                mel[frame][band] = (float) (LOG_SCALE * Math.log(Math.max(energy, 1e-10)));
                peak = Math.max(peak, mel[frame][band]);
            }
        }
        for (float[] frame : mel) {
            for (int band = 0; band < MEL_BANDS; band++) frame[band] = Math.max(frame[band], peak - 80) / 10 + 2;
        }
    }

    private void transform() {
        for (int i = 1, j = 0; i < FFT; i++) {
            int bit = FFT >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) { double swap = real[i]; real[i] = real[j]; real[j] = swap; }
        }
        for (int size = 2; size <= FFT; size <<= 1) {
            int half = size / 2;
            int step = FFT / size;
            for (int start = 0; start < FFT; start += size) {
                for (int k = 0; k < half; k++) {
                    double c = cos[k * step];
                    double s = -sin[k * step];
                    int a = start + k;
                    int b = a + half;
                    double re = real[b] * c - imaginary[b] * s;
                    double im = real[b] * s + imaginary[b] * c;
                    real[b] = real[a] - re;
                    imaginary[b] = imaginary[a] - im;
                    real[a] += re;
                    imaginary[a] += im;
                }
            }
        }
    }

    private static FloatBuffer read(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] chunk = new byte[16_384];
        for (int count; (count = input.read(chunk)) > 0; ) output.write(chunk, 0, count);
        ByteBuffer bytes = ByteBuffer.wrap(output.toByteArray()).order(ByteOrder.LITTLE_ENDIAN);
        if (bytes.remaining() < 8 || bytes.get() != 'L' || bytes.get() != 'U' || bytes.get() != 'M' || bytes.get() != 'I' || bytes.getInt() != 1) {
            throw new IOException("El modelo de activación no es válido.");
        }
        return bytes.asFloatBuffer();
    }

    private static float[] take(FloatBuffer data, int count) {
        float[] values = new float[count];
        data.get(values);
        return values;
    }

    /** Recibe un instante (frecuencia × canales) y devuelve otro, o null si aún le falta contexto. */
    private interface Layer {
        float[] push(float[] frame);
        void reset();
    }

    private static final class Convolution implements Layer {
        private final int time;
        private final int width;
        private final int bands;
        private final int inputs;
        private final int outputs;
        private final float floor;
        private final float[] weights;
        private final float[] bias;
        private final float[][] history;
        private final float[] output;
        private final float[] sum;
        private int seen;

        Convolution(FloatBuffer data, int time, int width, int bands, int inputs, int outputs, float floor) {
            this.time = time;
            this.width = width;
            this.bands = bands;
            this.inputs = inputs;
            this.outputs = outputs;
            this.floor = floor;
            weights = take(data, time * width * inputs * outputs);
            bias = take(data, outputs);
            history = new float[time][bands * inputs];
            output = new float[bands * outputs];
            sum = new float[outputs];
        }

        @Override
        public float[] push(float[] frame) {
            float[] oldest = history[0];
            for (int i = 1; i < time; i++) history[i - 1] = history[i];
            history[time - 1] = oldest;
            System.arraycopy(frame, 0, oldest, 0, oldest.length);
            if (seen < time) seen++;
            if (seen < time) return null;
            for (int band = 0; band < bands; band++) {
                System.arraycopy(bias, 0, sum, 0, outputs);
                for (int t = 0; t < time; t++) {
                    for (int w = 0; w < width; w++) {
                        int source = band + w - width / 2;
                        if (source < 0 || source >= bands) continue;
                        for (int in = 0; in < inputs; in++) {
                            float value = history[t][source * inputs + in];
                            int offset = ((t * width + w) * inputs + in) * outputs;
                            for (int out = 0; out < outputs; out++) sum[out] += value * weights[offset + out];
                        }
                    }
                }
                for (int out = 0; out < outputs; out++) {
                    float value = sum[out];
                    if (floor == floor) value = Math.max(value < 0 ? value * 0.2f : value, floor);
                    output[band * outputs + out] = value;
                }
            }
            return output;
        }

        @Override
        public void reset() { seen = 0; }
    }

    private static final class Pool implements Layer {
        private final int time;
        private final int channels;
        private final float[] output;
        private int seen;

        Pool(int time, int bands, int channels) {
            this.time = time;
            this.channels = channels;
            output = new float[bands / 2 * channels];
        }

        @Override
        public float[] push(float[] frame) {
            if (seen == 0) java.util.Arrays.fill(output, Float.NEGATIVE_INFINITY);
            for (int i = 0; i < frame.length; i++) {
                int target = i / channels / 2 * channels + i % channels;
                output[target] = Math.max(output[target], frame[i]);
            }
            seen = (seen + 1) % time;
            return seen == 0 ? output : null;
        }

        @Override
        public void reset() { seen = 0; }
    }

    private static final class Classifier {
        private static final int[] SIZES = { CONTEXT * EMBEDDING, 64, 32, 1 };
        private final float[][] weights = new float[3][];
        private final float[][] bias = new float[3][];
        private final float[][] scale = new float[2][];
        private final float[][] shift = new float[2][];

        Classifier(FloatBuffer data) {
            for (int i = 0; i < 3; i++) {
                weights[i] = take(data, SIZES[i] * SIZES[i + 1]);
                bias[i] = take(data, SIZES[i + 1]);
                if (i == 2) break;
                scale[i] = take(data, SIZES[i + 1]);
                shift[i] = take(data, SIZES[i + 1]);
            }
        }

        float score(float[] input) {
            float[] current = input;
            for (int layer = 0; layer < 3; layer++) {
                float[] next = bias[layer].clone();
                for (int in = 0; in < current.length; in++) {
                    float value = current[in];
                    int offset = in * next.length;
                    for (int out = 0; out < next.length; out++) next[out] += value * weights[layer][offset + out];
                }
                if (layer < 2) normalize(next, scale[layer], shift[layer]);
                current = next;
            }
            return (float) (1 / (1 + Math.exp(-current[0])));
        }

        private static void normalize(float[] values, float[] scale, float[] shift) {
            double mean = 0;
            for (float value : values) mean += value;
            mean /= values.length;
            double variance = 0;
            for (float value : values) variance += (value - mean) * (value - mean);
            double deviation = Math.sqrt(variance / values.length + 1e-5);
            for (int i = 0; i < values.length; i++) values[i] = Math.max(0, (float) ((values[i] - mean) / deviation) * scale[i] + shift[i]);
        }
    }
}
