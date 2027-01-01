// Run from the directory containing engine/ and models/ behind an HTTPS proxy.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import * as ort from "onnxruntime-node";
import { MeiteiLonEngine } from "./engine/tts/engine.js";

const token = process.env.MEITEILON_TTS_TOKEN;
if (!token || token.length < 32) throw Error("Set MEITEILON_TTS_TOKEN (32+ characters)");
const root = "./models/meiteilon-tts/";
const meta = JSON.parse(await readFile(root+"meta.json","utf8"));
const engine = await MeiteiLonEngine.create(ort, meta, name=>readFile(root+name+".onnx"), ()=>["cpu"]);

function wave(samples,rate) {
  if (!samples?.length || !Number.isInteger(rate) || rate <= 0) throw Error("Unexpected engine output");
  const n = samples.length*2;
  const b = Buffer.alloc(44+n);
  b.write("RIFF"); b.writeUInt32LE(36+n,4); b.write("WAVEfmt ",8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22);
  b.writeUInt32LE(rate,24); b.writeUInt32LE(rate*2,28);
  b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write("data",36); b.writeUInt32LE(n,40);
  samples.forEach((x,i)=>b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,x))*32767),44+i*2));
  return b;
}

let busy = false;
createServer(async (req,res)=>{
  const fail = code=>res.writeHead(code).end();
  if (req.method !== "POST" || req.url !== "/generate") return fail(404);
  if (req.headers.authorization !== "Bearer "+token) return fail(401);
  let input;
  try {
    let raw="";
    req.setEncoding("utf8");
    for await (const part of req) {
      raw+=part;
      if (raw.length>4096) return fail(413);
    }
    input=JSON.parse(raw);
  } catch { return fail(400); }
  const {text,speaker="M",steps=32}=input??{};
  if (typeof text!=="string" || text.length>300 || !/[ꯀ-ꯚꫠ-ꫪ]/u.test(text) ||
      !["M","F"].includes(speaker) || ![8,16,32].includes(steps)) return fail(400);
  if (busy) return fail(429);
  busy=true;
  try {
    const result=await engine.synthesize(text,{speaker,nSteps:steps});
    const body=wave(result.samples,result.sampleRate);
    res.writeHead(200,{"Content-Type":"audio/wav","Cache-Control":"no-store"}).end(body);
  } catch (err) { console.error(err.name); fail(500); }
  finally { busy=false; }
}).listen(8787,"127.0.0.1",()=>console.log("Listening on localhost:8787"));
