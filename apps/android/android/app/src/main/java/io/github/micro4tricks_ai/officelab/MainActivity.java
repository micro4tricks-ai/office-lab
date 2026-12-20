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
                if (path.length() > 1 && path.endsWith("/")) file = path + "index.html";
                else if (path.endsWith(".traineddata.gz")) file = path.substring(0, path.length() - 3);
            }
            return super.shouldInterceptRequest(view, file == null ? request : new FileRequest(request, url.buildUpon().path(file).build()));
        }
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
