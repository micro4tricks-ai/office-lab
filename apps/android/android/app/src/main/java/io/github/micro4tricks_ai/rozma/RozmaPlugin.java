package io.github.micro4tricks_ai.rozma;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.PermissionState;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.os.Build;
import androidx.core.content.ContextCompat;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * What the page cannot do by itself on Android: print, save where the person chooses (the
 * system's own picker, so no storage permission), and fetch an AI model.
 */
@CapacitorPlugin(name = "Rozma", permissions = { @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }) })
public class RozmaPlugin extends Plugin {

    /** A view that is on no screen never runs what is posted to it: the print window's waiting goes through this. */
    private final android.os.Handler main = new android.os.Handler(android.os.Looper.getMainLooper());

    /** Kept while the print dialog is open: a WebView nobody holds would be collected. */
    private WebView printing;

    /** A whole HTML document is laid out in a WebView of its own, off screen, and handed to the system's print dialog. */
    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html");
        String name = call.getString("name", "Rozma");
        // A test in the document's own page, written by the app (never by a file): "true" when it may be printed.
        String ready = call.getString("ready", "true");
        if (html == null) {
            call.reject("no document");
            return;
        }
        getActivity().runOnUiThread(() -> {
            WebView view = new WebView(getActivity());
            view.getSettings().setJavaScriptEnabled(true); // the documents lay themselves out (page numbers, fonts)
            view.getSettings().setAllowFileAccess(false);
            view.setWebViewClient(
                new WebViewClient() {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                        // The app's own files (fonts, scripts), the same way the main window gets them; nothing from outside,
                        // whatever the document asks for (a picture by address in the person's text, say).
                        Uri url = request.getUrl();
                        String scheme = url.getScheme();
                        if ("data".equals(scheme) || "blob".equals(scheme) || "about".equals(scheme)) return null;
                        if ("https".equals(scheme) && "localhost".equals(url.getHost())) return bridge.getLocalServer().shouldInterceptRequest(request);
                        return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", java.util.Map.of(), new java.io.ByteArrayInputStream(new byte[0]));
                    }

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                        return true; // the document stays the document: no link is followed
                    }

                    @Override
                    public void onPageFinished(WebView v, String url) {
                        // The document says when it is laid out (fonts in, pages cut); at most 20 seconds are waited.
                        waitThenPrint(v, name, ready, 0, call);
                    }
                }
            );
            printing = view;
            view.loadDataWithBaseURL(bridge.getLocalUrl() + "/", html, "text/html", "utf-8", null);
        });
    }

    private void waitThenPrint(WebView v, String name, String ready, int tries, PluginCall call) {
        v.evaluateJavascript(
            "(function(){try{return !!(" + ready + ")}catch(e){return false}})()",
            (answer) -> {
                if (!"true".equals(answer) && tries < 66) {
                    main.postDelayed(() -> waitThenPrint(v, name, ready, tries + 1, call), 300);
                    return;
                }
                main.postDelayed(
                    () -> {
                        PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                        manager.print(name, v.createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
                        call.resolve();
                    },
                    400
                );
            }
        );
    }

    /** `path` is a file the page wrote into the app's cache; it is copied to where the person says. */
    @PluginMethod
    public void saveAs(PluginCall call) {
        String path = call.getString("path");
        File from = path == null ? null : new File(getContext().getCacheDir(), path);
        if (from == null || !inside(getContext().getCacheDir(), from) || !from.isFile()) {
            call.reject("no file");
            return;
        }
        Intent ask = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        ask.addCategory(Intent.CATEGORY_OPENABLE);
        ask.setType(call.getString("type", "application/octet-stream"));
        ask.putExtra(Intent.EXTRA_TITLE, call.getString("name", from.getName()));
        startActivityForResult(call, ask, "saved");
    }

    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        JSObject out = new JSObject();
        Uri to = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (to == null) {
            out.put("saved", false); // the person changed their mind
            call.resolve(out);
            return;
        }
        File from = new File(getContext().getCacheDir(), call.getString("path"));
        new Thread(() -> {
            try (InputStream in = new FileInputStream(from); OutputStream o = getContext().getContentResolver().openOutputStream(to, "wt")) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = in.read(buf)) > 0; ) o.write(buf, 0, n);
                out.put("saved", true);
                out.put("name", Incoming.nameOf(getContext(), to));
                call.resolve(out);
            } catch (Exception e) {
                call.reject("write");
            }
        })
            .start();
    }

    static boolean inside(File root, File file) {
        try {
            return file.getCanonicalPath().startsWith(root.getCanonicalPath() + File.separator);
        } catch (Exception e) {
            return false;
        }
    }

    // ---- long jobs (see JobService)

    private boolean running;
    private String jobTitle = "";
    private String jobCancel = "";
    private final BroadcastReceiver cancelPressed = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            bridge.triggerWindowJSEvent("rozma-cancel"); // the page stops its own work
        }
    };

    @Override
    public void load() {
        ContextCompat.registerReceiver(getContext(), cancelPressed, new IntentFilter(JobService.CANCEL), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        try {
            getContext().unregisterReceiver(cancelPressed);
        } catch (Exception e) {
            /* was not registered */
        }
        stopJob();
    }

    /** Called once a job has been running for a few seconds. The first time, the person is asked whether notices may be shown. */
    @PluginMethod
    public void jobStart(PluginCall call) {
        jobTitle = call.getString("title", "");
        jobCancel = call.getString("cancel", "");
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT) {
            requestPermissionForAlias("notifications", call, "asked");
            return;
        }
        startJob(call);
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        startJob(call); // refused: the app is still kept alive, only without a visible notice
    }

    private void startJob(PluginCall call) {
        try {
            Intent start = new Intent(getContext(), JobService.class).putExtra("title", jobTitle).putExtra("cancel", jobCancel);
            ContextCompat.startForegroundService(getContext(), start);
            running = true;
        } catch (Exception e) {
            running = false; // the system refused (the app is not in front): the job goes on as before
        }
        JSObject out = new JSObject();
        out.put("ok", running);
        call.resolve(out);
    }

    @PluginMethod
    public void jobProgress(PluginCall call) {
        if (running) JobService.update(getContext(), jobTitle, call.getString("text", ""), Math.max(0, Math.min(100, call.getInt("percent", 0))), jobCancel);
        call.resolve();
    }

    @PluginMethod
    public void jobEnd(PluginCall call) {
        stopJob();
        call.resolve();
    }

    private void stopJob() {
        if (!running) return;
        running = false;
        getContext().stopService(new Intent(getContext(), JobService.class));
    }

    // ---- AI models (see Models)

    @PluginMethod
    public void models(PluginCall call) {
        JSObject out = new JSObject();
        out.put("list", Models.get(getContext()).list());
        call.resolve(out);
    }

    @PluginMethod
    public void getModel(PluginCall call) {
        JSObject out = new JSObject();
        out.put("ok", Models.get(getContext()).start(call.getString("id", "")));
        call.resolve(out);
    }

    @PluginMethod
    public void dropModel(PluginCall call) {
        JSObject out = new JSObject();
        out.put("ok", Models.get(getContext()).drop(call.getString("id", "")));
        call.resolve(out);
    }
}
