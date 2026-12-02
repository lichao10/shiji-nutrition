package app.shiji.nutrition;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.UUID;

// Only temporary images in this application's private camera directory are accessible.
public final class CameraImageProvider extends ContentProvider {
    private static File directory(Context context){return new File(context.getCacheDir(),"camera");}
    static Uri newImage(Context context)throws IOException {
        File dir=directory(context);
        if(!dir.isDirectory() && !dir.mkdirs())throw new IOException("Camera cache unavailable");
        File[] files=dir.listFiles();
        if(files!=null)for(File old:files){
            if(old.lastModified()<System.currentTimeMillis()-86400000L)old.delete();
        }
        String name=UUID.randomUUID()+".jpg";
        if(!new File(dir,name).createNewFile())throw new IOException("Cannot create photo");
        return new Uri.Builder().scheme("content").authority(context.getPackageName()+".camera").appendPath(name).build();
    }
    static File image(Context context,Uri uri)throws FileNotFoundException{
        String name=uri.getLastPathSegment();
        if(uri.getPathSegments().size()!=1 || name==null || !name.matches("[a-f0-9-]{36}\\.jpg"))throw new FileNotFoundException();
        File file=new File(directory(context),name);
        if(!file.isFile())throw new FileNotFoundException();
        return file;
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return "image/jpeg";}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        return ParcelFileDescriptor.open(image(getContext(),uri),ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order){
        String[] cols=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor cursor=new MatrixCursor(cols);
        try{
            File file=image(getContext(),uri);
            Object[] row=new Object[cols.length];
            for(int i=0;i<cols.length;i++){
                if(OpenableColumns.DISPLAY_NAME.equals(cols[i]))row[i]=file.getName();
                if(OpenableColumns.SIZE.equals(cols[i]))row[i]=file.length();
            }
            cursor.addRow(row);
        }catch(FileNotFoundException ignored){}
        return cursor;
    }
    @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
    @Override public int update(Uri uri,ContentValues values,String selection,String[] args){throw new UnsupportedOperationException();}
    @Override public int delete(Uri uri,String selection,String[] args){throw new UnsupportedOperationException();}
}
