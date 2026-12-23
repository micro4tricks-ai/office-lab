package io.github.micro4tricks_ai.rozma;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RozmaPlugin.class);
        if (savedInstanceState == null) Incoming.sweep(this);
        // (super.onCreate hands the starting intent to onNewIntent below.)
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (bridge == null) return;
        bridge.setWebViewClient(new PagesClient(bridge));
        // Back goes one page back, as in a browser; on the first page it leaves the app (which stays as it was).
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        WebView view = bridge.getWebView();
                        if (view.canGoBack()) view.goBack();
                        else moveTaskToBack(true);
                    }
                }
            );
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    /** Files from "Share" and "Open with", and the home-screen shortcuts (rozma://go/<page>). */
    private void handle(Intent intent) {
        if (intent == null || bridge == null) return;
        Uri data = intent.getData();
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && data != null && "rozma".equals(data.getScheme())) {
            String page = data.getLastPathSegment();
            if ("go".equals(data.getHost()) && page != null && page.matches("[a-z0-9-]{2,40}")) open("?go=" + page);
            return;
        }
        List<Uri> uris = Incoming.urisOf(this, intent);
        if (uris.isEmpty()) return;
        // Copying may take a while for large files: not on the main thread.
        new Thread(() -> {
            String token = Incoming.take(this, uris);
            if (token != null) runOnUiThread(() -> open("?open=" + token));
        })
            .start();
    }

    /** The first page sends on to the right one in the person's language. */
    private void open(String query) {
        bridge.getWebView().post(() -> bridge.getWebView().loadUrl(bridge.getLocalUrl() + "/" + query));
    }

    /**
     * Capacitor answers every address without a file name with the first page (it expects a
     * single-page app). Ours has one page per tool: /ar/merge-pdf/ is ar/merge-pdf/index.html.
     * And the Android build unpacks .gz files and drops the ending, so the OCR language files
     * are there under their short names (Tesseract reads both forms).
     */
    private static class PagesClient extends BridgeWebViewClient {

        PagesClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            String file = null;
            if ("localhost".equals(url.getHost()) && path != null) {
                WebResourceResponse own = answer(view, path);
                if (own != null) return own;
                if (path.length() > 1 && path.endsWith("/")) file = path + "index.html";
                else if (path.endsWith(".traineddata.gz")) file = path.substring(0, path.length() - 3);
            }
            return super.shouldInterceptRequest(view, file == null ? request : new FileRequest(request, url.buildUpon().path(file).build()));
        }
    }

    private static final Map<String, String> NO_CACHE = Map.of("Cache-Control", "no-store");

    /** Files handed over by other apps (/api/opened/<token>[/<n>]) and downloaded AI models (/models/...). */
    private static WebResourceResponse answer(WebView view, String path) {
        try {
            if (path.startsWith("/api/opened/")) {
                String[] parts = path.substring("/api/opened/".length()).split("/");
                List<Incoming.Item> items = Incoming.of(parts[0]);
                if (items == null) return new WebResourceResponse("application/json", "utf-8", 404, "Not Found", NO_CACHE, new ByteArrayInputStream("{}".getBytes(StandardCharsets.UTF_8)));
                if (parts.length == 1) return new WebResourceResponse("application/json", "utf-8", 200, "OK", NO_CACHE, new ByteArrayInputStream(Incoming.listJson(items).getBytes(StandardCharsets.UTF_8)));
                Incoming.Item item = items.get(Integer.parseInt(parts[1]));
                return new WebResourceResponse(item.type().isEmpty() ? "application/octet-stream" : item.type(), null, 200, "OK", NO_CACHE, new FileInputStream(item.file()));
            }
            if (path.startsWith("/models/")) {
                File f = Models.get(view.getContext()).file(path.substring("/models/".length()));
                if (f != null) return new WebResourceResponse("application/octet-stream", null, 200, "OK", Map.of("Content-Length", String.valueOf(f.length())), new FileInputStream(f));
            }
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", NO_CACHE, new ByteArrayInputStream(new byte[0]));
        }
        return null;
    }

    /** The same request, for another address. */
    private record FileRequest(WebResourceRequest request, Uri url) implements WebResourceRequest {
        @Override
        public Uri getUrl() {
            return url;
        }

        @Override
        public boolean isForMainFrame() {
            return request.isForMainFrame();
        }

        @Override
        public boolean isRedirect() {
            return request.isRedirect();
        }

        @Override
        public boolean hasGesture() {
            return request.hasGesture();
        }

        @Override
        public String getMethod() {
            return request.getMethod();
        }

        @Override
        public Map<String, String> getRequestHeaders() {
            return request.getRequestHeaders();
        }
    }
}
