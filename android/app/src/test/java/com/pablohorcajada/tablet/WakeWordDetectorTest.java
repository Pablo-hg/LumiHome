package com.pablohorcajada.tablet;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.ShortBuffer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

import org.junit.Test;

/**
 * «hey-lumi» y «otra-frase» son voces sintéticas. «voz-real» es una persona leyendo «De las siete maravillas,
 * la única que sigue en pie es la Gran Pirámide de Guiza» (FLEURS, Google, CC BY 4.0).
 */
public class WakeWordDetectorTest {
    private static WakeWordDetector detector() throws IOException {
        Path path = Paths.get("src/main/assets/lumi/hey-lumi.bin");
        try (InputStream model = Files.newInputStream(path)) {
            return new WakeWordDetector(model);
        }
    }

    private static int activations(String recording) throws IOException {
        WakeWordDetector detector = detector();
        WakeWordTrigger trigger = new WakeWordTrigger();
        ShortBuffer audio = ByteBuffer.wrap(Files.readAllBytes(Paths.get("src/test/resources/lumi", recording)))
            .order(ByteOrder.LITTLE_ENDIAN).asShortBuffer();
        short[] block = new short[WakeWordDetector.BLOCK_SAMPLES];
        int count = 0;
        while (audio.remaining() >= block.length) {
            audio.get(block);
            if (trigger.accept(detector.accept(block))) count++;
        }
        return count;
    }

    private static float highestScore(WakeWordDetector detector, String recording) throws IOException {
        ShortBuffer audio = ByteBuffer.wrap(Files.readAllBytes(Paths.get("src/test/resources/lumi", recording)))
            .order(ByteOrder.LITTLE_ENDIAN).asShortBuffer();
        short[] block = new short[WakeWordDetector.BLOCK_SAMPLES];
        float highest = 0;
        while (audio.remaining() >= block.length) {
            audio.get(block);
            highest = Math.max(highest, detector.accept(block));
        }
        return highest;
    }

    @Test
    public void reconoceLaFraseDeActivacion() throws IOException {
        assertTrue(highestScore(detector(), "hey-lumi.pcm") > 0.9f);
    }

    @Test
    public void ignoraOtrasFrases() throws IOException {
        assertTrue(highestScore(detector(), "otra-frase.pcm") < 0.1f);
    }

    @Test
    public void ignoraUnaVozRealQueNoDiceLaFrase() throws IOException {
        assertTrue(highestScore(detector(), "voz-real.pcm") < 0.1f);
        assertEquals(0, activations("voz-real.pcm"));
    }

    @Test
    public void seActivaUnaSolaVezPorFrase() throws IOException {
        assertEquals(1, activations("hey-lumi.pcm"));
    }

    @Test
    public void unPicoAisladoNoActiva() {
        WakeWordTrigger trigger = new WakeWordTrigger();
        for (float score : new float[] { 0.99f, 0.99f, 0.1f, 0.99f, 0.99f, 0f }) assertFalse(trigger.accept(score));
        assertFalse(trigger.accept(0.99f));
        assertFalse(trigger.accept(0.99f));
        assertTrue(trigger.accept(0.99f));
        assertFalse(trigger.accept(0.99f));
    }

    @Test
    public void reiniciarOlvidaElAudioAnterior() throws IOException {
        WakeWordDetector detector = detector();
        float first = highestScore(detector, "hey-lumi.pcm");
        detector.reset();
        assertEquals(0, detector.accept(new short[WakeWordDetector.BLOCK_SAMPLES]), 0);
        detector.reset();
        assertEquals(first, highestScore(detector, "hey-lumi.pcm"), 0);
    }

    @Test(expected = IOException.class)
    public void rechazaUnModeloDanado() throws IOException {
        new WakeWordDetector(new ByteArrayInputStream(new byte[] { 1, 2, 3, 4, 5, 6, 7, 8 }));
    }
}
