package app.shiji.nutrition;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.URL;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import javax.net.ssl.HttpsURLConnection;

final class AppUpdater {
    static final int PERMISSION_REQUEST = 45;
    private static final long MAX_SIZE = 128L * 1024 * 1024;
    private static final String RELEASES = "https://github.com/lichao10/shiji-nutrition/releases/download/v";
    private final Activity activity;
    private final ExecutorService network;
    private AlertDialog progress;
    private Future<?> task;
    private boolean resumed;
    private boolean waitingForPermission;
    private File ready;
    private String version;
    private int code;

    AppUpdater(Activity activity, ExecutorService network, Bundle saved) {
        this.activity = activity;
        this.network = network;
        if (saved != null && saved.containsKey("updatePermissionVersion")) {
            version = saved.getString("updatePermissionVersion");
            code = saved.getInt("updatePermissionCode");
            waitingForPermission = true;
        }
    }

    void saveState(Bundle out) {
        if (waitingForPermission) {
            out.putString("updatePermissionVersion", version);
            out.putInt("updatePermissionCode", code);
        }
    }

    void onResume() {
        resumed = true;
        if (ready != null) install();
    }

    void onPause() { resumed = false; }

    void permissionResult() {
        if (!waitingForPermission) return;
        waitingForPermission = false;
        if (activity.getPackageManager().canRequestPackageInstalls()) {
            // Recheck the cached file even if Android recreated the activity in Settings.
            start(version, code);
        } else {
            message("尚未允许食记安装应用，授权后可重新点「下载并安装」。");
        }
    }

    void stop() {
        if (task != null) task.cancel(true);
        if (progress != null) progress.dismiss();
        progress = null;
        task = null;
    }

    void start(String name, int requestedCode) {
        if (activity.isFinishing() || activity.isDestroyed() || progress != null || waitingForPermission) return;
        if (name == null || !name.matches("[0-9]+(?:\\.[0-9]+){1,2}") || requestedCode <= 0) {
            message("版本信息无效，请重新检查更新。");
            return;
        }
        version = name;
        code = requestedCode;
        ProgressBar bar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setIndeterminate(true);
        int inset = (int)(24 * activity.getResources().getDisplayMetrics().density);
        bar.setPadding(inset, 0, inset, inset);
        AlertDialog dialog = new AlertDialog.Builder(activity)
            .setTitle("更新食记 " + name)
            .setMessage("正在准备安装包…")
            .setView(bar)
            .setNegativeButton("取消", (d, which) -> stop())
            .setOnCancelListener(d -> stop()).create();
        dialog.setCanceledOnTouchOutside(false);
        progress = dialog;
        dialog.show();
        task = network.submit(() -> {
            try {
                File apk = prepare(name, requestedCode, (bytes, total) -> activity.runOnUiThread(() -> {
                    if (progress != dialog) return;
                    if (bytes < 0) {
                        dialog.setMessage("正在校验安装包…");
                    } else if (total > 0) {
                        int percent = (int)(100 * bytes / total);
                        bar.setIndeterminate(false);
                        bar.setProgress(percent);
                        dialog.setMessage("正在下载 " + percent + "%");
                    } else {
                        dialog.setMessage("已下载 " + bytes / 1024 + " KB");
                    }
                }));
                activity.runOnUiThread(() -> {
                    if (progress != dialog) return;
                    dialog.dismiss();
                    progress = null;
                    task = null;
                    ready = apk;
                    if (resumed) install();
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> {
                    if (progress != dialog) return;
                    stop();
                    message(e instanceof InvalidApk ? "安装包校验失败，请重新检查更新。" :
                        "下载失败，请检查网络和剩余空间后重试。");
                });
            }
        });
    }

    private void install() {
        File apk = ready;
        ready = null;
        try {
            if (!activity.getPackageManager().canRequestPackageInstalls()) {
                waitingForPermission = true;
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
                activity.startActivityForResult(settings, PERMISSION_REQUEST);
                return;
            }
            Intent installer = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(UpdateProvider.uriFor(activity, apk), UpdateProvider.MIME)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(installer);
        } catch (RuntimeException e) {
            waitingForPermission = false;
            message("系统未能打开安装界面，请检查食记的安装权限。");
        }
    }

    private interface Progress { void update(long bytes, long total); }
    private static final class InvalidApk extends IOException {}

    private File prepare(String name, int requestedCode, Progress report) throws Exception {
        PackageManager pm = activity.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo current = pm.getPackageInfo(activity.getPackageName(), flags);
        if (requestedCode <= versionCode(current)) throw new InvalidApk();
        File apk = UpdateProvider.fileFor(activity, requestedCode);
        if (apk.isFile() && matches(apk, current, name, requestedCode, flags)) return apk;
        File incoming = File.createTempFile("shiji-download-", ".apk", activity.getCacheDir());
        try {
            download(new URL(RELEASES + name + "/Shiji-" + name + ".apk"), incoming, report);
            report.update(-1, 0);
            if (!matches(incoming, current, name, requestedCode, flags)) throw new InvalidApk();
            if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
            if (!incoming.renameTo(apk)) throw new IOException("Cannot store package");
            return apk;
        } finally {
            if (incoming.exists()) incoming.delete();
        }
    }

    private static long versionCode(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private static Signature[] signers(PackageInfo info) {
        if (Build.VERSION.SDK_INT < 28) return info.signatures;
        return info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
    }

    private boolean matches(File file, PackageInfo current, String name, int requestedCode, int flags) {
        PackageInfo apk = activity.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(), flags);
        if (apk == null || !current.packageName.equals(apk.packageName) ||
            versionCode(apk) != requestedCode || !name.equals(apk.versionName)) return false;
        Signature[] actual = signers(apk);
        return actual != null && actual.length > 0 && Arrays.equals(signers(current), actual);
    }

    private static void download(URL url, File file, Progress report) throws IOException {
        for (int redirects = 0; redirects <= 5; redirects++) {
            String host = url.getHost();
            if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null ||
                !(host.equals("github.com") || host.endsWith(".githubusercontent.com"))) throw new InvalidApk();
            HttpsURLConnection conn = (HttpsURLConnection)url.openConnection();
            try {
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(25000);
                conn.setRequestProperty("Accept-Encoding", "identity");
                int status = conn.getResponseCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    String location = conn.getHeaderField("Location");
                    if (location == null) throw new IOException("Missing redirect");
                    url = new URL(url, location);
                    continue;
                }
                if (status != 200) throw new IOException("Download unavailable");
                long total = conn.getContentLengthLong();
                if (total > MAX_SIZE) throw new InvalidApk();
                report.update(0, total);
                try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(file)) {
                    byte[] buffer = new byte[32768];
                    long received = 0, lastReport = 0;
                    int count;
                    while ((count = in.read(buffer)) != -1) {
                        if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
                        received += count;
                        if (received > MAX_SIZE) throw new InvalidApk();
                        out.write(buffer, 0, count);
                        if (received - lastReport >= 65536 || received == total) {
                            report.update(received, total);
                            lastReport = received;
                        }
                    }
                    if (received == 0 || (total > 0 && received != total)) throw new InvalidApk();
                }
                return;
            } finally {
                conn.disconnect();
            }
        }
        throw new IOException("Redirect limit");
    }

    private void message(String text) {
        Toast.makeText(activity, text, Toast.LENGTH_LONG).show();
    }
}
