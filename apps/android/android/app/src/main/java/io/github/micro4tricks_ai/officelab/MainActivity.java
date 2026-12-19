package io.github.micro4tricks_ai.officelab;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (bridge != null) bridge.setWebViewClient(new PagesClient(bridge));
    }

    /**
     * Capacitor answers every address without a file name with the first page (it expects a
     * single-page app). Ours has one page per tool: /ar/merge-pdf/ is ar/merge-pdf/index.html.
     */
    private static class PagesClient extends BridgeWebViewClient {

        PagesClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            boolean ours = "localhost".equals(url.getHost()) && path != null && path.length() > 1 && path.endsWith("/");
            return super.shouldInterceptRequest(view, ours ? new PageRequest(request, url.buildUpon().path(path + "index.html").build()) : request);
        }
    }

    /** The same request, for another address. */
    private record PageRequest(WebResourceRequest request, Uri url) implements WebResourceRequest {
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
