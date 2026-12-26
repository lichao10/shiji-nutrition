"""Bundle the Android UI and catalog in a double-clickable, offline HTML preview."""
import base64
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
BRIDGE = r"""
(() => {
  const providers = {
    openai: ["https://api.openai.com/v1/chat/completions", "gpt-6.1-terra"],
    deepseek: ["https://api.deepseek.com/chat/completions", "deepseek-flash"]
  };
  const keyStore = "shiji.preview.keys.v2";
  const legacy = "shiji.preview.deepseek.override.v1";
  function list(){
    const saved=localStorage.getItem(keyStore);
    if(saved){
      const {slots,active}=JSON.parse(saved);
      return {slots,active};
    }
    const prior=localStorage.getItem(legacy);
    return {slots:prior?{deepseek:prior}:{},active:{}};
  }
  function slots(r,p){
    return Object.keys(r.slots).filter(i=>i===p||i.startsWith(p+"-"));
  }
  function current(r,p){
    const choices=slots(r,p);return choices.includes(r.active[p])?r.active[p]:choices[0]||"";
  }
  function value(r,id){return r.slots[id]||"";}
  function persist(r){
    try{localStorage.setItem(keyStore,JSON.stringify(r));localStorage.removeItem(legacy);return true;}catch{return false;}
  }
  window.FoodDevice = {
    readData: () => localStorage.getItem("shiji.preview.v1"),
    writeData(data) {
      try { localStorage.setItem("shiji.preview.v1", data); return true; }
      catch { return false; }
    },
    keyIds(p){return slots(list(),p).join(",");},
    activeId(p){return current(list(),p);},
    keyHint(id){const key=value(list(),id);return key.length>5?key.slice(-4):"已保存";},
    hasKey(p){return Boolean(current(list(),p));},
    addKey(p,key){
      if(!Object.prototype.hasOwnProperty.call(providers,p)||!key||key.length>1024)return false;
      const r=list(),id=slots(r,p).find(i=>value(r,i)===key)||p+"-"+crypto.randomUUID();
      r.slots[id]=key;
      r.active[p]=id;return persist(r);
    },
    selectKey(p,id){const r=list();if(!slots(r,p).includes(id))return false;r.active[p]=id;return persist(r);},
    deleteKey(id){
      const r=list(),p=id.split("-")[0];if(!slots(r,p).includes(id))return false;
      delete r.slots[id];if(r.active[p]===id)delete r.active[p];return persist(r);
    },
    async identify(job, provider, hint, image) {
      const [url, model] = providers[provider];
      const content = [{type:"text", text:hint || "读取食品标签或估算图中食物"}];
      if (image) content.push({type:"image_url", image_url:{url:image}});
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 70000);
      try {
        const response = await fetch(url, {
          method: "POST", redirect:"error", credentials:"omit", referrerPolicy:"no-referrer",
          signal:controller.signal,
          headers:{"Authorization":"Bearer " + value(list(),current(list(),provider)), "Content-Type":"application/json"},
          body:JSON.stringify({model, messages:[
            {role:"system", content:__INSTRUCTION__}, {role:"user", content}
          ], response_format:{type:"json_object"}})
        });
        if (!response.ok) {
          const message = {401:"请检查密钥",402:"余额不足",429:"额度不足或请求过于频繁"}[response.status] || "服务暂时未接受请求";
          throw Error("HTTP " + response.status + " · " + message);
        }
        const result = (await response.json()).choices?.[0]?.message?.content;
        if (typeof result !== "string") throw Error("服务返回了无效的数据");
        window.aiReply(job, true, result);
      } catch(e) {
        const msg = e.name === "AbortError" ? "请求超时" : e instanceof TypeError ? "浏览器无法连接服务商，请检查网络或跨域限制。" : e.message;
        window.aiReply(job, false, msg);
      } finally { clearTimeout(timeout); }
    }
  };
})();
"""

def source(name):
    return (ASSETS / name).read_text(encoding="utf-8")

def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError("Preview template changed: " + old[:40])
    return text.replace(old, new)

def build():
    java = (ROOT / "android/MainActivity.java").read_text(encoding="utf-8")
    definition = java.split("private static final String INSTRUCTION =", 1)[1].split("private String query", 1)[0]
    prompt = "".join(json.loads(token) for token in re.findall(r'"(?:[^"\\]|\\.)*"', definition))
    if not prompt:
        raise ValueError("Missing identification prompt")
    app = replace_once(source("app.js"), 'const response=await fetch("foods.json");if(!response.ok)throw Error("无法读取内置食物库");base=await response.json();',
                       'base=JSON.parse(document.getElementById("catalogData").textContent);')
    forms = source("forms.js")
    bridge = BRIDGE.replace("__INSTRUCTION__", json.dumps(prompt))
    scripts = [bridge, source("core.js"), source("ui.js"), app, source("food-options.js"), source("preferences.js"), source("history.js"), source("updates.js"), forms]
    hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(js.encode()).digest()).decode() + "'" for js in scripts]
    page = source("index.html").replace("script-src 'self'", "script-src " + " ".join(hashes))
    page = page.replace("connect-src 'self'", "connect-src https://api.openai.com https://api.deepseek.com")
    page = replace_once(page, "<title>食记</title>", "<title>食记 · 电脑试玩</title>")
    page = replace_once(page, '<link rel="stylesheet" href="style.css">', "<style>" + source("style.css") + "</style>")
    data = source("foods.json").replace("<",r"\u003c")
    version_data=source("version.json").replace("<",r"\u003c")
    page = replace_once(page, '<script src="core.js"></script><script src="ui.js"></script><script src="app.js"></script><script src="food-options.js"></script><script src="preferences.js"></script><script src="history.js"></script><script src="updates.js"></script><script src="forms.js"></script>',
                        '<script type="application/json" id="buildVersion">'+version_data+'</script>\n'+
                        '<script type="application/json" id="catalogData">' + data + "</script>\n" +
                        "\n".join("<script>" + js + "</script>" for js in scripts))
    notice = (ROOT / "LICENSE").read_text(encoding="utf-8")
    if "-->" in notice:
        raise ValueError("Invalid license comment")
    page = replace_once(page, "</body>", "<!--\n" + notice + "\n-->\n</body>")
    path = ROOT / "release/食记-电脑试玩.html"
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(page.encode("utf-8"))
    print(path)

if __name__ == "__main__":
    build()
