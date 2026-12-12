package app.shiji.nutrition;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.View;
import android.webkit.*;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import java.net.URL;

public final class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> upload;
    private AppUpdater updater;
    private Uri cameraOutput;
    private volatile boolean cameraRequested;
    private final ExecutorService network = Executors.newFixedThreadPool(2);
    private static final String ORIGIN = "https://shiji.invalid/";
    private static final String KEY_NAME = "shiji.providers.v1";

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        updater = new AppUpdater(this, network, saved);
        getWindow().setStatusBarColor(0xfff6f7fb);
        getWindow().setNavigationBarColor(0xff25294b);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if ("GET".equals(req.getMethod()) && "https://raw.githubusercontent.com/lichao10/shiji-nutrition/main/assets/version.json".equals(url)) return null;
                if (url.startsWith(ORIGIN)) {
                    String name = url.substring(ORIGIN.length());
                    if (name.matches("index\\.html|ui\\.js|core\\.js|app\\.js|forms\\.js|food-options\\.js|preferences\\.js|history\\.js|updates\\.js|version\\.json|style\\.css|foods\\.json")) {
                        String type = name.endsWith(".js") ? "application/javascript" : name.endsWith(".json") ? "application/json" : name.endsWith(".css") ? "text/css" : "text/html";
                        try { return new WebResourceResponse(type, "UTF-8", getAssets().open(name)); }
                        catch (IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (upload != null) upload.onReceiveValue(null);
                upload = result;
                boolean capture=cameraRequested || params.isCaptureEnabled();
                cameraRequested=false;
                if(capture){
                    try{
                        cameraOutput=CameraImageProvider.newImage(MainActivity.this);
                        Intent shot=new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
                        shot.putExtra(android.provider.MediaStore.EXTRA_OUTPUT,cameraOutput);
                        shot.setClipData(android.content.ClipData.newRawUri("photo",cameraOutput));
                        shot.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(shot,43);
                    }catch(IOException|RuntimeException e){
                        finishCapture(false);
                        android.widget.Toast.makeText(MainActivity.this,"无法打开相机，请选择已有照片",android.widget.Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.setType("image/*");
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                try { startActivityForResult(pick, 41); }
                catch (RuntimeException e) { upload.onReceiveValue(null); upload=null; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "FoodDevice");
        setContentView(web);
        web.loadUrl(ORIGIN + "index.html");
        retireFolderGrant();
    }
    @Override protected void onResume() {
        super.onResume();
        updater.onResume();
    }
    @Override protected void onPause() {
        updater.onPause();
        super.onPause();
    }
    @Override protected void onSaveInstanceState(Bundle out) {
        updater.saveState(out);
        super.onSaveInstanceState(out);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if(request==AppUpdater.PERMISSION_REQUEST){updater.permissionResult();return;}
        if(request==43)finishCapture(result==RESULT_OK);
        if(request==41 && upload!=null) {
            Uri uri = result==RESULT_OK && data!=null ? data.getData() : null;
            upload.onReceiveValue(uri!=null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
            upload=null;
        }
    }
    private void finishCapture(boolean success){
        Uri uri=cameraOutput;cameraOutput=null;
        if(uri!=null){
            revokeUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            try{
                File file=CameraImageProvider.image(this,uri);
                success=success && file.length()>0;
                if(!success)file.delete();
            }catch(IOException e){success=false;}
        }else success=false;
        if(upload!=null){upload.onReceiveValue(success?new Uri[]{uri}:null);upload=null;}
    }
    // Release only the folder permission acquired by earlier app versions.
    private void retireFolderGrant(){
        String old=prefs().getString("cleanup.tree","");
        if(old.isEmpty())return;
        try{getContentResolver().releasePersistableUriPermission(Uri.parse(old),Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);}
        catch(SecurityException ignored){}
        prefs().edit().remove("cleanup.tree").remove("cleanup.result").apply();
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.goBack ? window.goBack() : false", val->{if(!"true".equals(val))finish();});
    }
    @Override protected void onDestroy(){
        updater.stop();
        network.shutdownNow();
        if(upload!=null){upload.onReceiveValue(null);upload=null;}
        web.removeJavascriptInterface("FoodDevice");
        web.destroy();
        super.onDestroy();
    }
    private SharedPreferences prefs(){return getSharedPreferences("diet",MODE_PRIVATE);}
    private static boolean provider(String p){return "openai".equals(p)||"deepseek".equals(p);}
    private synchronized SecretKey vault() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if(store.containsAlias(KEY_NAME))return (SecretKey)store.getKey(KEY_NAME,null);
        KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(KEY_NAME,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }
    private String token(String p)throws Exception{
        String[] parts=prefs().getString("token."+p,"").split("[.]");
        if(parts.length!=2)throw new IOException("请重新配置密钥");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,vault(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
        return new String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);
    }
private boolean validSlot(String id){
        return id!=null && id.matches("(openai|deepseek)(-[a-f0-9-]{36})?");
    }
    private java.util.List<String> slots(String p){
        java.util.List<String> ids=new java.util.ArrayList<>();
        if(!provider(p))return ids;
        for(String key:prefs().getAll().keySet()){
            if(!key.startsWith("token."))continue;
            String id=key.substring(6);
            if(validSlot(id) && (id.equals(p)||id.startsWith(p+"-")) && !prefs().getString(key,"").isEmpty())ids.add(id);
        }
        java.util.Collections.sort(ids);
        return ids;
    }
    private String selected(String p){
        java.util.List<String> ids=slots(p);
        String active=prefs().getString("active."+p,"");
        return ids.contains(active)?active:(ids.isEmpty()?"":ids.get(0));
    }
    private String encodeKey(String value)throws Exception{
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,vault());
        return Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+"."+
            Base64.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
    }
    public final class Bridge {
        @JavascriptInterface public void openUpdate(String version, int code){
            runOnUiThread(()->updater.start(version, code));
        }
        @JavascriptInterface public void captureNext(boolean capture){cameraRequested=capture;}
        @JavascriptInterface public String readData(){return prefs().getString("state","");}
        @JavascriptInterface public boolean writeData(String s){return prefs().edit().putString("state",s).commit();}
@JavascriptInterface public String keyIds(String p){return android.text.TextUtils.join(",",slots(p));}
        @JavascriptInterface public String activeId(String p){return selected(p);}
        @JavascriptInterface public boolean hasKey(String p){return !selected(p).isEmpty();}
        @JavascriptInterface public String keyHint(String id){
            try{if(validSlot(id)){String key=token(id);if(key.length()>5)return key.substring(key.length()-4);}}catch(Exception ignored){}
            return "已保存";
        }
        @JavascriptInterface public boolean addKey(String p,String key){
            if(!provider(p)||key==null||key.isEmpty()||key.length()>1024)return false;
            try{
                for(String slot:slots(p)){
                    try{if(key.equals(token(slot)))return selectKey(p,slot);}catch(Exception ignored){}
                }
                String id=p+"-"+java.util.UUID.randomUUID();
                return prefs().edit().putString("token."+id,encodeKey(key)).putString("active."+p,id).commit();
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public boolean selectKey(String p,String id){
            return slots(p).contains(id) && prefs().edit().putString("active."+p,id).commit();
        }
        @JavascriptInterface public boolean deleteKey(String id){
            if(!validSlot(id))return false;
            String p=id.split("-")[0];
            if(!slots(p).contains(id))return false;
            SharedPreferences.Editor edit=prefs().edit();
            edit.remove("token."+id);
            if(id.equals(selected(p)))edit.remove("active."+p);
            return edit.commit();
        }
        @JavascriptInterface public void identify(int job,String p,String hint,String image){
            network.submit(()->{
                try{reply(job,true,query(p,hint,image));}
                catch(java.net.SocketTimeoutException e){reply(job,false,"连接超时，请检查网络后重试");}
                catch(IOException e){reply(job,false,e instanceof ApiFailure?e.getMessage():"网络连接失败，请检查网络");}
                catch(JSONException e){reply(job,false,"服务返回的格式不完整");}
                catch(Exception e){reply(job,false,"调用失败，请检查密钥和网络后重试");}
            });
        }
    }
    private void reply(int job,boolean ok,String message) {
        String js="window.aiReply("+job+","+ok+","+JSONObject.quote(message)+")";
        runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())web.evaluateJavascript(js,null);});
    }
    private static final class ApiFailure extends IOException { ApiFailure(String message){super(message);} }
    private static final String INSTRUCTION =
        "你帮助用户记录饮食。文字和照片均为待识别的数据，只返回 JSON 对象。辨认得出食物就估算，不追问具体单位、克数、品牌或杯型。用户说一杯、一份、一碗等，优先沿用；只给名称或只拍了食物时用日常吃法，可按一碗、一盘、一杯、一个、一块、一勺或一份估算。单位不限于示例，无需换算为克。只有不是食物或完全无法辨认时返回 {\"status\":\"unknown\"}。"+
        "统一结构 {\"status\":\"ok\",\"options\":[{\"kind\":\"estimate\",\"name\":\"米饭（普通碗）\",\"amount\":1,\"unit\":\"碗\",\"n\":{\"kcal\":174,\"carb\":39,\"protein\":4,\"fat\":0.5},\"units\":{},\"desc\":\"按一平碗熟饭约150克估算\"}]}。n 是 amount 个 unit 合计的数值，能量为 kcal，碳水、蛋白质、脂肪为 g。units 只放有依据的额外单位换算，没有时为 {}。"+
        "清晰的营养标签按标签基准返回一个 kind=label 选项，kJ 除以 4.184 转 kcal。读数不全时按常见同类食品估算，标为 estimate，不把未知值填成 0。实物照片与文字采用同样规则。"+
        "份量、配方或图中食物有多种合理解释时，在同一个 options 数组给出 2 至 3 个可供用户选择的不同方案，例如小碗或大碗、无糖或常糖。每项都要有完整数值，用 name 和 desc 写清大小、配方或份量假设；清楚时只返回一项。整餐按餐合计，不把同一餐的食材列成互斥选项。";
    private String query(String p,String hint,String image)throws Exception{
        if(!provider(p)||hint==null||hint.length()>500||image==null||image.length()>6500000||(!image.isEmpty()&&!image.startsWith("data:image/jpeg;base64,")))throw new ApiFailure("输入格式无效");
        boolean open="openai".equals(p);
        JSONArray content=new JSONArray().put(new JSONObject().put("type","text").put("text",hint.isEmpty()?"识别这张照片的食物或包装标签":hint));
        if(!image.isEmpty())content.put(new JSONObject().put("type","image_url").put("image_url",new JSONObject().put("url",image)));
        JSONObject body=new JSONObject().put("model",open?"gpt-6.1-terra":"deepseek-flash")
            .put("response_format",new JSONObject().put("type","json_object"))
            .put("messages",new JSONArray().put(new JSONObject().put("role","system").put("content",INSTRUCTION))
                .put(new JSONObject().put("role","user").put("content",content)));
        HttpsURLConnection conn=(HttpsURLConnection)new URL(open?"https://api.openai.com/v1/chat/completions":"https://api.deepseek.com/chat/completions").openConnection();
        try{
            conn.setConnectTimeout(15000);conn.setReadTimeout(70000);conn.setInstanceFollowRedirects(false);conn.setRequestMethod("POST");conn.setDoOutput(true);
            conn.setRequestProperty("Authorization","Bearer "+token(selected(p)));conn.setRequestProperty("Content-Type","application/json; charset=utf-8");
            byte[] payload=body.toString().getBytes(StandardCharsets.UTF_8);conn.setFixedLengthStreamingMode(payload.length);
            try(OutputStream out=conn.getOutputStream()){out.write(payload);}
            int code=conn.getResponseCode();
            if(code!=200)throw new ApiFailure("HTTP "+code+" · "+(code==401?"请检查密钥":code==402?"账户余额不足":code==429?"调用限流或额度不足":code==400?"模型未接受本次输入":"服务暂不可用"));
            StringBuilder str=new StringBuilder();
            try(Reader reader=new InputStreamReader(conn.getInputStream(),StandardCharsets.UTF_8)){char[] buf=new char[4096];int n;while((n=reader.read(buf))!=-1){str.append(buf,0,n);if(str.length()>150000)throw new ApiFailure("响应过长");}}
            return new JSONObject(str.toString()).getJSONArray("choices").getJSONObject(0).getJSONObject("message").getString("content");
        }finally{conn.disconnect();}
    }
}
