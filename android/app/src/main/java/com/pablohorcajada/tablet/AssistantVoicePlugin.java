package com.pablohorcajada.tablet;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

import java.util.ArrayList;

@CapacitorPlugin(
    name = "AssistantVoice",
    permissions = { @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class AssistantVoicePlugin extends Plugin implements RecognitionListener {
    private SpeechRecognizer recognizer;
    private PluginCall activeCall;

    @PluginMethod
    public void available(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject(AppLocale.text(getContext(), R.string.error_voice_microphone_permission));
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject(AppLocale.text(getContext(), R.string.error_voice_unavailable));
            return;
        }

        getActivity().runOnUiThread(() -> {
            cancelActiveCall(AppLocale.text(getContext(), R.string.error_voice_replaced));
            WakeWordListener.get(getContext()).suspend();
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(this);
            activeCall = call;
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "es-ES"));
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            // These are hints: the recognition service may choose its own endpointing.
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 750L);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            recognizer.startListening(intent);
        });
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            cancelActiveCall(AppLocale.text(getContext(), R.string.error_voice_cancelled));
            call.resolve();
        });
    }

    @Override
    public void onResults(Bundle results) {
        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        PluginCall call = activeCall;
        activeCall = null;
        destroyRecognizer();
        if (call == null) return;
        JSObject result = new JSObject();
        result.put("text", matches == null || matches.isEmpty() ? "" : matches.get(0));
        call.resolve(result);
    }

    @Override
    public void onPartialResults(Bundle partialResults) {
        ArrayList<String> matches = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null || matches.isEmpty()) return;
        JSObject event = new JSObject();
        event.put("text", matches.get(0));
        notifyListeners("partialResult", event);
    }

    @Override
    public void onError(int error) {
        PluginCall call = activeCall;
        activeCall = null;
        destroyRecognizer();
        if (call != null) call.reject(recognitionError(error));
    }

    private void cancelActiveCall(String message) {
        PluginCall call = activeCall;
        activeCall = null;
        if (recognizer != null) recognizer.cancel();
        destroyRecognizer();
        if (call != null) call.reject(message);
    }

    private void destroyRecognizer() {
        if (recognizer == null) return;
        recognizer.destroy();
        recognizer = null;
        WakeWordListener.get(getContext()).resume();
    }

    private String recognitionError(int error) {
        if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) return AppLocale.text(getContext(), R.string.error_voice_not_detected);
        if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) return AppLocale.text(getContext(), R.string.error_voice_android_permission);
        if (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) return AppLocale.text(getContext(), R.string.error_voice_network);
        if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) return AppLocale.text(getContext(), R.string.error_voice_busy);
        return AppLocale.text(getContext(), R.string.error_voice_code, error);
    }

    @Override public void onReadyForSpeech(Bundle params) {}
    @Override public void onBeginningOfSpeech() {}
    @Override public void onRmsChanged(float rmsdB) {}
    @Override public void onBufferReceived(byte[] buffer) {}
    @Override public void onEndOfSpeech() {}
    @Override public void onEvent(int eventType, Bundle params) {}

    @Override
    protected void handleOnDestroy() {
        getActivity().runOnUiThread(() -> cancelActiveCall(AppLocale.text(getContext(), R.string.error_voice_app_closed)));
        super.handleOnDestroy();
    }
}
