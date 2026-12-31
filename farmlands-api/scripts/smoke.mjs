// Exercise compiled production entrypoints using disposable local resources only.
import {MongoMemoryReplSet} from "mongodb-memory-server";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";
import {createServer} from "node:net";
const db = await MongoMemoryReplSet.create({
  binary:{version:"7.0.24"},
  replSet:{count:1,args:process.platform==="win32"?[]:["--nounixsocket"]}
});
let server;
try {
  const socket = createServer();
  socket.listen(0,"127.0.0.1");
  await once(socket,"listening");
  const port = socket.address().port;
  socket.close();
  await once(socket,"close");
  const env = {...process.env,NODE_ENV:"production",HOST:"127.0.0.1",PORT:String(port),
    MONGODB_URI:db.getUri("smoke"),FRONTEND_URL:"https://example.invalid",
    SMTP_HOST:"127.0.0.1",SMTP_PORT:"1",SMTP_USER:"test",SMTP_PASSWORD:"test",
    SMTP_FROM_EMAIL:"test@example.invalid",GOOGLE_CLIENT_ID:"test",
    OTP_HASH_SECRET:crypto.randomUUID(),SMS_PROVIDER:"MSG91",
    MSG91_AUTH_KEY:"test",MSG91_TEMPLATE_ID:"test"};
  const run = file=>spawn(process.execPath,[file],{env,stdio:"inherit"});
  for(let i=0;i<2;i++){
    const [code] = await once(run("dist/scripts/create-indexes.js"),"exit");
    assert.equal(code,0);
  }
  server=run("dist/src/server.js");
  let ready=false;
  for(let i=0;i<100 && server.exitCode===null;i++){
    await delay(200);
    const response=await fetch("http://127.0.0.1:"+port+"/api/v1/health").catch(()=>null);
    if(response?.ok){
      assert.equal((await response.json()).services.database,"connected");
      ready=true;
      break;
    }
  }
  assert.ok(ready,"Server readiness failed");
  console.log("Production startup and health check passed");
} finally {
  if(server && server.exitCode===null){
    const exited=once(server,"exit");
    server.kill("SIGTERM");
    await exited;
  }
  await db.stop();
}
