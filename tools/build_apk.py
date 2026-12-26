"""Build the self-contained APK with JDK 17+ and Android SDK build-tools 35."""
import argparse
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--build-tools", type=Path, required=True)
parser.add_argument("--platform", type=Path, required=True, help="Directory containing android.jar")
parser.add_argument("--jdk", type=Path, required=True)
args = parser.parse_args()
tools, platform, jdk = args.build_tools.resolve(), args.platform.resolve()/"android.jar", args.jdk.resolve()/"bin"
java = jdk/"java.exe"
release = ROOT/"release"
release.mkdir(exist_ok=True)
signing = Path(os.environ["LOCALAPPDATA"])/"ShijiSigning"
signing.mkdir(exist_ok=True)
store, pwfile = signing/"personal.p12", signing/"store.pass"
env = os.environ.copy()
env["JAVA_HOME"] = str(jdk.parent)
def run(*args, cwd=None):
    subprocess.run(list(map(str,args)), cwd=cwd, env=env, check=True)
if not store.exists():
    pwfile.write_text(secrets.token_urlsafe(32), encoding="ascii")
    run(jdk/"keytool.exe","-genkeypair","-storetype","PKCS12","-keystore",store,"-storepass:file",pwfile,
        "-alias","shiji","-keyalg","RSA","-keysize","3072","-validity","10000","-dname","CN=Shiji Personal")
with tempfile.TemporaryDirectory(prefix="shiji-") as tmp:
    buf = Path(tmp)
    classes=buf/"classes"
    classes.mkdir()
    unsigned,aligned=buf/"unsigned.apk",buf/"aligned.apk"
    assets = buf/"assets"
    assets.mkdir()
    shutil.copyfile(ROOT/"LICENSE",assets/"LICENSE.txt")
    for name in ("index.html", "style.css", "ui.js", "app.js", "core.js", "forms.js", "food-options.js", "preferences.js", "history.js", "updates.js", "version.json", "foods.json"):
        shutil.copyfile(ROOT/"assets"/name, assets/name)
    run(tools/"aapt.exe","package","-f","-M",ROOT/"android/AndroidManifest.xml","-S",ROOT/"android/res",
        "-A",assets,"-I",platform,"-F",unsigned)
    run(jdk/"javac.exe","-encoding","UTF-8","--release","8","-classpath",platform,"-d",classes,ROOT/"android/MainActivity.java",ROOT/"android/CameraImageProvider.java",
        ROOT/"android/AppUpdater.java",ROOT/"android/UpdateProvider.java")
    run(jdk/"jar.exe","cf",buf/"classes.jar","-C",classes,".")
    run(java,"-cp",tools/"lib/d8.jar","com.android.tools.r8.D8","--min-api","26","--lib",platform,
        "--output",buf,buf/"classes.jar")
    run(tools/"aapt.exe","add",unsigned,"classes.dex",cwd=buf)
    run(tools/"zipalign.exe","-f","4",unsigned,aligned)
    manifest=ElementTree.parse(ROOT/"android/AndroidManifest.xml").getroot()
    version=manifest.attrib["{http://schemas.android.com/apk/res/android}versionName"]
    info=json.loads((assets/"version.json").read_text(encoding="utf8"))
    code=int(manifest.attrib["{http://schemas.android.com/apk/res/android}versionCode"])
    if info["version"]!=version or info["versionCode"]!=code:
        raise ValueError("Android manifest and version.json must identify the same release")
    apk=release/f"Shiji-{version}.apk"
    signer=tools/"lib/apksigner.jar"
    run(java,"-jar",signer,"sign","--ks",store,"--ks-pass","file:"+str(pwfile),"--v4-signing-enabled","false","--out",apk,aligned)
    run(java,"-jar",signer,"verify","--verbose",apk)
    print(apk)
