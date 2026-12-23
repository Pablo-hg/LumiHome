package com.pablohorcajada.tablet;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.util.Log;

import java.io.InputStream;

/**
 * Mantiene el micrófono abierto para detectar «Hey Lumi» mientras la aplicación está en primer plano.
 * El audio se analiza en memoria y se descarta: no se graba ni se envía.
 *
 * Android solo entrega el micrófono a una aplicación a la vez, así que el dictado llama a suspend()
 * antes de escuchar y a resume() al terminar.
 */
final class WakeWordListener {
    interface Callback { void onWakeWord(); }

    private static final String TAG = "WakeWordListener";
    private static final String MODEL = "lumi/hey-lumi.bin";
    private static final float THRESHOLD = 0.5f;
    private static final int COOLDOWN_BLOCKS = 25;
    private static final long STOP_TIMEOUT_MILLIS = 1_000;
    private static final long RETRY_MILLIS = 5_000;

    private static WakeWordListener instance;

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private Callback callback;
    private boolean enabled;
    private boolean foreground = true;
    private boolean suspended;
    private Session session;

    static synchronized WakeWordListener get(Context context) {
        if (instance == null) instance = new WakeWordListener(context.getApplicationContext());
        return instance;
    }

    private WakeWordListener(Context context) { this.context = context; }

    synchronized void setCallback(Callback value) { callback = value; }

    /** Devuelve false si otra actividad más reciente ya ha tomado el relevo. */
    synchronized boolean clearCallback(Callback value) {
        if (callback != value) return false;
        callback = null;
        return true;
    }

    synchronized void setEnabled(boolean value) { enabled = value; update(); }

    synchronized void setForeground(boolean value) { foreground = value; update(); }

    synchronized void suspend() { suspended = true; update(); }

    synchronized void resume() { suspended = false; update(); }

    synchronized boolean isListening() { return session != null && session.isAlive(); }

    private synchronized void update() {
        boolean wanted = enabled && foreground && !suspended
            && context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        if (wanted == isListening()) return;
        if (wanted) {
            session = new Session();
            session.start();
        } else if (session != null) {
            session.close();
            session = null;
        }
    }

    private synchronized void detected(Session source) {
        // Una detección que llega tarde, con el dictado ya abierto, no debe interrumpirlo.
        if (source == session && callback != null) callback.onWakeWord();
    }

    private final class Session extends Thread {
        private volatile boolean active = true;

        Session() { super("hey-lumi"); }

        /** Espera a que el micrófono quede libre para que el dictado pueda abrirlo a continuación. */
        void close() {
            active = false;
            try {
                join(STOP_TIMEOUT_MILLIS);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
            }
        }

        @Override
        @SuppressLint("MissingPermission")
        public void run() {
            Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
            AudioRecord recorder = null;
            try (InputStream model = context.getAssets().open(MODEL)) {
                WakeWordDetector detector = new WakeWordDetector(model);
                int minimum = AudioRecord.getMinBufferSize(WakeWordDetector.SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                recorder = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, WakeWordDetector.SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minimum, WakeWordDetector.SAMPLE_RATE * 2));
                if (recorder.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("El micrófono no está disponible.");
                recorder.startRecording();
                listen(recorder, detector);
            } catch (Exception error) {
                // Lumi sigue disponible con el botón aunque falle la escucha.
                Log.w(TAG, "No se puede escuchar «Hey Lumi».", error);
                main.postDelayed(WakeWordListener.this::update, RETRY_MILLIS);
            } finally {
                if (recorder != null) recorder.release();
            }
        }

        private void listen(AudioRecord recorder, WakeWordDetector detector) {
            short[] block = new short[WakeWordDetector.BLOCK_SAMPLES];
            int filled = 0;
            int cooldown = 0;
            while (active) {
                int read = recorder.read(block, filled, block.length - filled);
                if (read < 0) throw new IllegalStateException("El micrófono ha dejado de responder (" + read + ").");
                filled += read;
                if (filled < block.length) continue;
                filled = 0;
                float score = detector.accept(block);
                if (cooldown > 0) cooldown--;
                else if (score >= THRESHOLD && active) {
                    cooldown = COOLDOWN_BLOCKS;
                    main.post(() -> detected(this));
                }
            }
        }
    }
}
