package com.pablohorcajada.tablet;

/**
 * Decide cuándo las puntuaciones del detector equivalen a haber oído «Hey Lumi».
 * La frase mantiene la puntuación alta varios bloques; una palabra parecida suele dar un pico aislado.
 */
final class WakeWordTrigger {
    static final float THRESHOLD = 0.7f;
    static final int CONSECUTIVE_BLOCKS = 3;
    static final int COOLDOWN_BLOCKS = 25;

    private int consecutive;
    private int cooldown;

    /** Recibe la puntuación de cada bloque de 80 ms y devuelve true una sola vez por frase. */
    boolean accept(float score) {
        if (cooldown > 0) {
            cooldown--;
            return false;
        }
        consecutive = score >= THRESHOLD ? consecutive + 1 : 0;
        if (consecutive < CONSECUTIVE_BLOCKS) return false;
        consecutive = 0;
        cooldown = COOLDOWN_BLOCKS;
        return true;
    }
}
