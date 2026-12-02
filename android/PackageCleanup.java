package app.shiji.nutrition;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.Locale;

public final class PackageCleanup extends JobService {
    private static final int JOB=3419;
    private volatile boolean stopped;
    public static void schedule(Context context){
        if(context.getSharedPreferences("diet",MODE_PRIVATE).getString("cleanup.tree","").isEmpty())return;
        JobScheduler scheduler=(JobScheduler)context.getSystemService(JOB_SCHEDULER_SERVICE);
        scheduler.schedule(new JobInfo.Builder(JOB,new ComponentName(context,PackageCleanup.class))
            .setOverrideDeadline(0).build());
    }
    public static final class AfterUpdate extends BroadcastReceiver {
        @Override public void onReceive(Context context,Intent intent){
            if(Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction()))schedule(context);
        }
    }
    @Override public boolean onStartJob(JobParameters job){
        stopped=false;
        new Thread(()->{
            SharedPreferences prefs=getSharedPreferences("diet",MODE_PRIVATE);
            String tree=prefs.getString("cleanup.tree","");
            String result;
            try{result=clean(tree);}catch(Exception e){result="无法读取该文件夹，请重新选择。";}
            if(!stopped && tree.equals(prefs.getString("cleanup.tree",""))){
                prefs.edit().putString("cleanup.result",result).apply();jobFinished(job,false);
            }else if(!stopped){jobFinished(job,false);}
        },"shiji-apk-cleanup").start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters job){stopped=true;return true;}
    private byte[] digest(InputStream input)throws Exception{
        if(input==null)throw new java.io.IOException();
        try(InputStream stream=input){
            MessageDigest sha=MessageDigest.getInstance("SHA-256");
            byte[] buf=new byte[32768];int count;
            while((count=stream.read(buf))!=-1){
                if(stopped)throw new InterruptedException();
                sha.update(buf,0,count);
            }
            return sha.digest();
        }
    }
    private String clean(String folder)throws Exception{
        if(folder.isEmpty())return "";
        Uri tree=Uri.parse(folder),children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
        String[] columns={Document.COLUMN_DOCUMENT_ID,Document.COLUMN_DISPLAY_NAME,Document.COLUMN_SIZE,Document.COLUMN_FLAGS};
        File installed=new File(getApplicationInfo().sourceDir);
        byte[] current=null;int removed=0;boolean failed=false;
        try(Cursor cursor=getContentResolver().query(children,columns,null,null,null)){
            if(cursor==null)throw new java.io.IOException();
            while(!stopped && cursor.moveToNext()){
                String name=cursor.getString(1);
                if(name==null || !name.toLowerCase(Locale.ROOT).endsWith(".apk") || cursor.isNull(2) || cursor.getLong(2)!=installed.length())continue;
                Uri file=DocumentsContract.buildDocumentUriUsingTree(tree,cursor.getString(0));
                if(current==null)current=digest(new FileInputStream(installed));
                try{
                    if(!MessageDigest.isEqual(current,digest(getContentResolver().openInputStream(file))))continue;
                    if(stopped || !folder.equals(getSharedPreferences("diet",MODE_PRIVATE).getString("cleanup.tree","")))break;
                    if((cursor.getInt(3)&Document.FLAG_SUPPORTS_DELETE)!=0 && DocumentsContract.deleteDocument(getContentResolver(),file))removed++;
                    else failed=true;
                }catch(java.io.FileNotFoundException ignored){}catch(Exception e){failed=true;}
            }
        }
        if(failed)return "文件夹未允许删除，或安装包正在使用。";
        return removed>0?"已清理 "+removed+" 个与当前版本相同的安装包。":"已启用，将自动清理此文件夹中与当前版本相同的安装包。";
    }
}
