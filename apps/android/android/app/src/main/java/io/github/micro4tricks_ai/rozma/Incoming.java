package io.github.micro4tricks_ai.rozma;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import androidx.core.content.IntentCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Files other apps hand over ("Share", "Open with"). Each is copied into the app's own cache, so
 * the page reads it like any file and no storage permission is needed. Only the page of this
 * app can read them, by a random token, as on the desktop (/api/opened/<token>).
 */
final class Incoming {

    record Item(File file, String name, String type) {}

    private static final Map<String, List<Item>> opened = new LinkedHashMap<>();

    /**
     * Only files another app offers through its own provider. Never a path (file://), a resource, or
     * an address of this app's own providers: another app must not be able to make this one read
     * its own private files.
     */
    static boolean foreign(Context context, Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null) return false;
        String authority = uri.getAuthority();
        authority = authority.substring(authority.lastIndexOf('@') + 1); // "10@authority" names another user's copy
        if (authority.startsWith(context.getPackageName())) return false;
        android.content.pm.ProviderInfo who = context.getPackageManager().resolveContentProvider(authority, 0);
        return who == null || !context.getPackageName().equals(who.packageName);
    }

    /** The addresses an intent carries, checked. */
    static List<Uri> urisOf(Context context, Intent intent) {
        List<Uri> all = raw(intent);
        List<Uri> out = new ArrayList<>();
        for (Uri u : all) if (foreign(context, u)) out.add(u);
        return out;
    }

    private static List<Uri> raw(Intent intent) {
        List<Uri> out = new ArrayList<>();
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri one = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (one != null) out.add(one);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            List<Uri> many = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (many != null) out.addAll(many);
        } else if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            out.add(intent.getData());
        }
        ClipData clip = out.isEmpty() && !Intent.ACTION_VIEW.equals(action) ? intent.getClipData() : null;
        for (int i = 0; clip != null && i < clip.getItemCount(); i++) if (clip.getItemAt(i).getUri() != null) out.add(clip.getItemAt(i).getUri());
        return out.size() > 200 ? out.subList(0, 200) : out;
    }

    static String nameOf(Context context, Uri uri) {
        String name = null;
        try (Cursor c = context.getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) name = c.getString(0);
        } catch (Exception e) {
            /* some apps answer nothing */
        }
        if (name == null || name.isEmpty()) name = uri.getLastPathSegment();
        if (name == null || name.isEmpty()) name = "file";
        name = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
        return name.length() > 120 ? name.substring(name.length() - 120) : name;
    }

    /** Copies the files (slow for large ones: call off the main thread) and gives the token the page asks with; null when nothing came. */
    static String take(Context context, List<Uri> uris) {
        File root = new File(context.getCacheDir(), "opened");
        String token = UUID.randomUUID().toString();
        File dir = new File(root, token);
        List<Item> items = new ArrayList<>();
        if (!dir.mkdirs()) return null;
        int n = 0;
        for (Uri uri : uris) {
            String name = nameOf(context, uri);
            String type = context.getContentResolver().getType(uri);
            if (type == null) type = "";
            // A shared file may come without an ending ("12345"): the tools tell kinds by the name.
            if (!name.contains(".") && !type.isEmpty()) {
                String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
                if (ext != null) name = name + "." + ext;
            }
            File to = new File(dir, (n++) + "");
            try (InputStream in = context.getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(to)) {
                if (in == null) continue;
                byte[] buf = new byte[1 << 16];
                for (int k; (k = in.read(buf)) > 0; ) out.write(buf, 0, k);
                items.add(new Item(to, name, type));
            } catch (Exception e) {
                /* a file that cannot be read is left out */
            }
        }
        if (items.isEmpty()) return null;
        synchronized (opened) {
            opened.put(token, items);
            // What was handed over before is not kept for ever.
            while (opened.size() > 3) {
                String old = opened.keySet().iterator().next();
                opened.remove(old);
                delete(new File(root, old));
            }
        }
        return token;
    }

    /** Left by an earlier start of the app. */
    static void sweep(Context context) {
        delete(new File(context.getCacheDir(), "opened"));
    }

    private static void delete(File f) {
        File[] inside = f.listFiles();
        if (inside != null) for (File x : inside) delete(x);
        f.delete();
    }

    static List<Item> of(String token) {
        synchronized (opened) {
            return opened.get(token);
        }
    }

    static String listJson(List<Item> items) {
        JSONArray out = new JSONArray();
        try {
            for (Item i : items) out.put(new JSONObject().put("name", i.name()).put("size", i.file().length()).put("type", i.type()));
        } catch (Exception e) {
            /* fixed keys: cannot fail */
        }
        return out.toString();
    }

    private Incoming() {}
}
