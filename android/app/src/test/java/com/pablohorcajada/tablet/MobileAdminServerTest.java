package com.pablohorcajada.tablet;

import android.content.Context;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;

import java.net.HttpURLConnection;
import java.net.URL;
import java.net.Socket;
import java.util.Set;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

@RunWith(RobolectricTestRunner.class)
public class MobileAdminServerTest {
    private static final String DASHBOARD = PabloTabletDatabase.DASHBOARD_KEY;

    @Test
    public void pairingPutRevisionProtectionAndRevocationWorkOverHttp() throws Exception {
        Context context = RuntimeEnvironment.getApplication();
        PabloTabletDatabase database = new PabloTabletDatabase(context, null);
        MobileAdminRepository repository = new MobileAdminRepository(context, database);
        MobileAdminServer server = new MobileAdminServer(context, database, repository, new MobilePairingRateLimiter(), "127.0.0.1", 0);
        try {
            long revision = database.writeStorage(DASHBOARD, "{\"calendarEvents\":[]}");
            server.start(5000, true);
            String base = "http://127.0.0.1:" + server.getListeningPort();
            assertEquals(200, request(base, "/api/health", "GET", null, null).code);
            assertEquals(401, request(base, "/api/state", "GET", null, null).code);
            MobileAdminRepository.PairingSession pairing = repository.createPairing(base);
            JSONObject payload = new JSONObject().put("pairingToken", pairing.token).put("deviceName", "Prueba").put("userAgent", "Test");
            Reply requested = request(base, "/api/pair/request", "POST", null, payload);
            assertEquals(201, requested.code);
            String id = requested.body.getString("requestId");
            String credential = repository.approve(id);
            assertNotNull(credential);
            assertEquals(200, request(base, "/api/state", "GET", credential, null).code);
            try (Socket socket = new Socket("127.0.0.1", server.getListeningPort())) {
                socket.setSoTimeout(5000);
                String upgrade = "GET /ws?token=" + credential + " HTTP/1.1\r\n"
                    + "Host: 127.0.0.1:" + server.getListeningPort() + "\r\n"
                    + "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                    + "Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n";
                socket.getOutputStream().write(upgrade.getBytes(StandardCharsets.US_ASCII));
                socket.getOutputStream().flush();
                BufferedInputStream frames = new BufferedInputStream(socket.getInputStream());
                assertEquals(true, readHttpHeaders(frames).startsWith("HTTP/1.1 101"));
                assertEquals("connected", readTextFrame(frames).getString("type"));
                JSONObject state = new JSONObject("{\"calendarEvents\":[{\"id\":\"local-test\",\"source\":\"local\",\"title\":\"Reunión\"}]}");
                JSONObject change = new JSONObject().put("state", state).put("expectedUpdatedAt", revision);
                Reply saved = request(base, "/api/state", "PUT", credential, change);
                assertEquals(saved.body.toString(), 200, saved.code);
                assertEquals(state.toString(), database.readStorage(DASHBOARD).value);
                assertEquals("state-changed", readTextFrame(frames).getString("type"));
                assertEquals(409, request(base, "/api/state", "PUT", credential, change).code);
                assertEquals(state.toString(), database.readStorage(DASHBOARD).value);
                String deviceId = repository.authenticate(credential).id;
                repository.revokeDevice(deviceId);
                server.disconnectDevices(Set.of(deviceId));
                assertEquals("authorization-revoked", readTextFrame(frames).getString("type"));
                assertEquals(401, request(base, "/api/state", "GET", credential, null).code);
            }
        } finally {
            server.stop();
            database.close();
        }
    }

    private static String readHttpHeaders(InputStream input) throws Exception {
        ByteArrayOutputStream header = new ByteArrayOutputStream();
        while (header.size() < 8192) {
            int value = input.read();
            if (value < 0) break;
            header.write(value);
            String text = header.toString("US-ASCII");
            if (text.endsWith("\r\n\r\n")) return text;
        }
        throw new IllegalStateException("Incomplete WebSocket upgrade");
    }

    private static JSONObject readTextFrame(InputStream input) throws Exception {
        assertEquals(0x81, input.read());
        int length = input.read();
        if (length < 0 || length > 125) throw new IllegalStateException("Unexpected server frame length");
        byte[] text = input.readNBytes(length);
        assertEquals(length, text.length);
        return new JSONObject(new String(text, StandardCharsets.UTF_8));
    }

    private static Reply request(String base, String path, String method, String token, JSONObject payload) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(base + path).openConnection();
        try {
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(5000);
            connection.setRequestMethod(method);
            if (token != null) connection.setRequestProperty("Authorization", "Bearer " + token);
            if (payload != null) {
                byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (java.io.OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int code = connection.getResponseCode();
            try (InputStream input = code >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
                return new Reply(code, new JSONObject(new String(input.readAllBytes(), StandardCharsets.UTF_8)));
            }
        } finally {
            connection.disconnect();
        }
    }

    private static final class Reply {
        final int code;
        final JSONObject body;
        Reply(int code, JSONObject body) { this.code = code; this.body = body; }
    }
}
