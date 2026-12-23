package io.github.micro4tricks_ai.rozma;

import android.content.Context;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The AI models three tools need (translation, background removal, enlarging). They are too large
 * for the app: the person downloads one from inside it, once. The list (fixed revisions, SHA-256)
 * is assets/models.json, the same file the desktop app uses. A file is kept only when its checksum
 * is right. MainActivity serves the folder to the page as /models/.
 */
final class Models {

    record Part(String path, String url, String sha256, long size) {}

    private static final class Job {
        volatile String state = "downloading";
        volatile long done;
        volatile String error;
        volatile boolean stop;
    }

    private static Models one;
    private final File root;
    private final Map<String, List<Part>> all = new LinkedHashMap<>();
    private final Map<String, Job> busy = new LinkedHashMap<>();

    static synchronized Models get(Context context) {
        if (one == null) one = new Models(context.getApplicationContext());
        return one;
    }

    private Models(Context context) {
        root = new File(context.getFilesDir(), "models");
        try (InputStream in = context.getAssets().open("models.json")) {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            byte[] buf = new byte[1 << 14];
            for (int n; (n = in.read(buf)) > 0; ) text.write(buf, 0, n);
            JSONObject json = new JSONObject(text.toString("UTF-8"));
            for (Iterator<String> ids = json.keys(); ids.hasNext(); ) {
                String id = ids.next();
                JSONArray files = json.getJSONArray(id);
                List<Part> parts = new ArrayList<>();
                for (int i = 0; i < files.length(); i++) {
                    JSONObject f = files.getJSONObject(i);
                    parts.add(new Part(f.getString("path"), f.getString("url"), f.getString("sha256"), f.getLong("size")));
                }
                all.put(id, parts);
            }
        } catch (Exception e) {
            /* no list: no models to offer */
        }
    }

    /** The file for /models/<path>, when it was downloaded. */
    File file(String path) {
        File f = new File(root, path);
        return RozmaPlugin.inside(root, f) && f.isFile() ? f : null;
    }

    private boolean here(String id) {
        for (Part p : all.get(id)) {
            File f = new File(root, p.path());
            if (!f.isFile() || f.length() != p.size()) return false;
        }
        return true;
    }

    synchronized JSArray list() {
        JSArray out = new JSArray();
        for (String id : all.keySet()) {
            long size = 0;
            for (Part p : all.get(id)) size += p.size();
            Job job = busy.get(id);
            JSObject m = new JSObject();
            m.put("id", id);
            m.put("size", size);
            m.put("state", job != null ? job.state : here(id) ? "ready" : "none");
            m.put("done", job != null ? job.done : 0);
            if (job != null && job.error != null) m.put("error", job.error);
            out.put(m);
        }
        return out;
    }

    synchronized boolean start(String id) {
        if (!all.containsKey(id)) return false;
        Job before = busy.get(id);
        if (before != null && !"failed".equals(before.state)) return true;
        Job job = new Job();
        busy.put(id, job);
        new Thread(() -> {
            try {
                root.mkdirs();
                if (root.getUsableSpace() < 50_000_000L + sizeOf(id)) throw new Problem("space");
                for (Part p : all.get(id)) fetch(p, job);
                forget(id, job);
            } catch (Exception e) {
                if (job.stop) forget(id, job);
                else {
                    android.util.Log.w("Rozma", "model " + id + ": " + e);
                    job.error = e instanceof Problem ? e.getMessage() : "network";
                    job.state = "failed";
                }
            }
        })
            .start();
        return true;
    }

    private long sizeOf(String id) {
        long size = 0;
        for (Part p : all.get(id)) size += p.size();
        return size;
    }

    private synchronized void forget(String id, Job job) {
        if (busy.get(id) == job) busy.remove(id);
    }

    /** Stops a download, or deletes the model's files. */
    synchronized boolean drop(String id) {
        if (!all.containsKey(id)) return false;
        Job job = busy.remove(id);
        if (job != null) job.stop = true;
        for (Part p : all.get(id)) {
            new File(root, p.path()).delete();
            new File(root, p.path() + ".part").delete();
        }
        return true;
    }

    private static final class Problem extends Exception {

        Problem(String why) {
            super(why);
        }
    }

    private void fetch(Part p, Job job) throws Exception {
        File to = new File(root, p.path());
        long before = job.done;
        if (to.isFile() && to.length() == p.size()) {
            job.done = before + p.size();
            return;
        }
        File part = new File(root, p.path() + ".part");
        File dir = part.getParentFile();
        if (dir != null) dir.mkdirs();
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        HttpURLConnection c = (HttpURLConnection) new URL(p.url()).openConnection();
        c.setRequestProperty("User-Agent", "Rozma"); // the same plain name from every copy
        c.setConnectTimeout(20_000);
        c.setReadTimeout(30_000);
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
            if (c.getResponseCode() != 200) throw new Problem("network");
            byte[] buf = new byte[1 << 16];
            for (int n; (n = in.read(buf)) > 0; ) {
                if (job.stop) throw new Problem("stopped");
                out.write(buf, 0, n);
                sha.update(buf, 0, n);
                job.done += n;
            }
        } finally {
            c.disconnect();
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : sha.digest()) hex.append(String.format("%02x", b));
        if (!hex.toString().equals(p.sha256())) {
            part.delete();
            throw new Problem("checksum");
        }
        to.delete();
        if (!part.renameTo(to)) throw new Problem("space");
        job.done = before + p.size();
    }
}
