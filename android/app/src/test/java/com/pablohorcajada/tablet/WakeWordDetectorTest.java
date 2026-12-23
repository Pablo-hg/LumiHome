package com.pablohorcajada.tablet;

import static org.junit.Assert.assertEquals;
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

/** Las grabaciones son voces sintéticas: «Hey Lumi» y tres frases cotidianas sin la palabra de activación. */
public class WakeWordDetectorTest {
    private static WakeWordDetector detector() throws IOException {
        Path path = Paths.get("src/main/assets/lumi/hey-lumi.bin");
        try (InputStream model = Files.newInputStream(path)) {
            return new WakeWordDetector(model);
        }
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
