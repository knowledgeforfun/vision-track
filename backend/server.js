import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import pg from "pg";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { z } from "zod";

dotenv.config();
const { Pool } = pg;
const app = express();
const PORT = process.env.PORT || 10000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!process.env.DATABASE_URL || !JWT_SECRET) {
  console.error("DATABASE_URL and JWT_SECRET are required.");
  process.exit(1);
}
const pool = new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DATABASE_URL.includes("localhost")?false:{rejectUnauthorized:false},max:5});

const allowedOrigins = (process.env.FRONTEND_ORIGIN || "").split(",").map(x=>x.trim()).filter(Boolean);
const normalizeHost = host =>- host.toLowerCase().replace(/^www\./, "");

app.use(helmet({crossOriginResourcePolicy:{policy:"cross-origin"}}));

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);

    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== "https:") return cb(null, false);
      return cb(null, true);
    } catch {
      return cb(null, false);
    }
  }
}));


app.use(express.json({limit:"30kb"}));


const asyncRoute = fn => (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const urlSchema = z.string().url().refine(v=>["http:","https:"].includes(new URL(v).protocol),"Only http/https URLs are allowed");
const auth = asyncRoute(async(req,res,next)=>{
  const raw=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!raw)return res.status(401).json({error:"Sign in required."});
  try{const p=jwt.verify(raw,JWT_SECRET);req.user={id:p.sub,email:p.email};next()}catch{return res.status(401).json({error:"Session expired. Sign in again."})}
});
const signToken = u => jwt.sign({email:u.email},JWT_SECRET,{subject:u.id,expiresIn:"7d"});
const slug = () => crypto.randomBytes(7).toString("hex");
function deviceBrowser(ua=""){
 const device=/iPad|Tablet/i.test(ua)?"Tablet":/Mobi|Android/i.test(ua)?"Mobile":"Desktop";
 const browser=/Edg\//.test(ua)?"Edge":/Chrome\//.test(ua)?"Chrome":/Firefox\//.test(ua)?"Firefox":/Safari\//.test(ua)?"Safari":"Other";
 return {device,browser};
}
app.get("/health",(req,res)=>res.json({ok:true,service:"VISION TRACK API"}));

app.post("/api/auth/register",asyncRoute(async(req,res)=>{
 const schema=z.object({email:z.string().email().max(254),password:z.string().min(8).max(100)});
 const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Enter a valid email and password of at least 8 characters."});
 const email=parsed.data.email.toLowerCase();
 const existing=await pool.query("SELECT id FROM users WHERE email=$1",[email]);if(existing.rowCount)return res.status(409).json({error:"An account with this email already exists."});
 const hash=await bcrypt.hash(parsed.data.password,12);
 const {rows}=await pool.query("INSERT INTO users(email,password_hash) VALUES($1,$2) RETURNING id,email",[email,hash]);
 const user=rows[0];res.status(201).json({token:signToken(user),user});
}));
app.post("/api/auth/login",asyncRoute(async(req,res)=>{
 const parsed=z.object({email:z.string().email(),password:z.string().min(1)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"Enter your email and password."});
 const {rows}=await pool.query("SELECT id,email,password_hash FROM users WHERE email=$1",[parsed.data.email.toLowerCase()]);
 if(!rows[0]||!(await bcrypt.compare(parsed.data.password,rows[0].password_hash)))return res.status(401).json({error:"Incorrect email or password."});
 const user={id:rows[0].id,email:rows[0].email};res.json({token:signToken(user),user});
}));
app.get("/api/me",auth,(req,res)=>res.json(req.user));

app.get("/api/qrs",auth,asyncRoute(async(req,res)=>{
 const {rows}=await pool.query("SELECT id,name,slug,destination_url,enabled,created_at FROM qr_codes WHERE owner_id=$1 ORDER BY created_at DESC",[req.user.id]);res.json(rows);
}));
app.post("/api/qrs",auth,asyncRoute(async(req,res)=>{
 const p=z.object({name:z.string().trim().min(1).max(80),destination_url:urlSchema}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a QR name and valid http/https destination URL."});
 const {rows}=await pool.query("INSERT INTO qr_codes(owner_id,name,slug,destination_url) VALUES($1,$2,$3,$4) RETURNING id,name,slug,destination_url,enabled,created_at",[req.user.id,p.data.name,slug(),p.data.destination_url]);res.status(201).json(rows[0]);
}));
app.patch("/api/qrs/:id",auth,asyncRoute(async(req,res)=>{
 const p=z.object({destination_url:urlSchema.optional(),enabled:z.boolean().optional()}).refine(x=>x.destination_url!==undefined||x.enabled!==undefined).safeParse(req.body);if(!p.success)return res.status(400).json({error:"Provide a valid destination URL or enabled status."});
 const {rows}=await pool.query("UPDATE qr_codes SET destination_url=COALESCE($1,destination_url),enabled=COALESCE($2,enabled) WHERE id=$3 AND owner_id=$4 RETURNING id,name,slug,destination_url,enabled",[p.data.destination_url??null,p.data.enabled??null,req.params.id,req.user.id]);
 if(!rows[0])return res.status(404).json({error:"QR code not found."});res.json(rows[0]);
}));

app.get("/api/sites",auth,asyncRoute(async(req,res)=>{
 const {rows}=await pool.query("SELECT id,name,domain,created_at FROM tracked_sites WHERE owner_id=$1 ORDER BY created_at DESC",[req.user.id]);res.json(rows);
}));
app.post("/api/sites",auth,asyncRoute(async(req,res)=>{
 const p=z.object({name:z.string().trim().min(1).max(80),domain:z.string().trim().min(3).max(253)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a website name and valid domain."});
 let domain=p.data.domain.toLowerCase().replace(/^https?:\/\//,"").split("/")[0].replace(/^www\./,"");
 if(!/^(?=.{3,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(domain))return res.status(400).json({error:"Enter a domain such as example.com."});
 const {rows}=await pool.query("INSERT INTO tracked_sites(owner_id,name,domain) VALUES($1,$2,$3) RETURNING id,name,domain,created_at",[req.user.id,p.data.name,domain]);res.status(201).json(rows[0]);
}));
// DELETE WEBSITE API — paste here

app.delete("/api/sites/:id", auth, asyncRoute(async (req, res) => {
  const parsed = z.string().uuid().safeParse(req.params.id);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid website ID." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      "SELECT id FROM tracked_sites WHERE id=$1 AND owner_id=$2 FOR UPDATE",
      [parsed.data, req.user.id]
    );

    if (!rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Website not found." });
    }

    await client.query(
      "DELETE FROM web_events WHERE site_id=$1",
      [parsed.data]
    );

    await client.query(
      "DELETE FROM tracked_sites WHERE id=$1 AND owner_id=$2",
      [parsed.data, req.user.id]
    );

    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}));

app.get("/api/stats",auth,asyncRoute(async(req,res)=>{
 const [q,s,w,e]=await Promise.all([
  pool.query("SELECT COUNT(*)::int n FROM qr_codes WHERE owner_id=$1",[req.user.id]),
  pool.query("SELECT COUNT(*)::int n FROM scan_events x JOIN qr_codes q ON q.id=x.qr_code_id WHERE q.owner_id=$1",[req.user.id]),
  pool.query("SELECT COUNT(*)::int n FROM tracked_sites WHERE owner_id=$1",[req.user.id]),
  pool.query("SELECT COUNT(*)::int n,COUNT(*) FILTER(WHERE event_name='page_view')::int views,COUNT(*) FILTER(WHERE event_name='click')::int clicks FROM web_events e JOIN tracked_sites s ON s.id=e.site_id WHERE s.owner_id=$1",[req.user.id])
 ]);
 res.json({qrs:q.rows[0].n,scans:s.rows[0].n,sites:w.rows[0].n,events:e.rows[0].n,page_views:e.rows[0].views,clicks:e.rows[0].clicks});
}));
app.get("/api/reports/qr",auth,asyncRoute(async(req,res)=>{
 const {rows}=await pool.query("SELECT q.id,q.name,COUNT(s.id)::int scans FROM qr_codes q LEFT JOIN scan_events s ON s.qr_code_id=q.id WHERE q.owner_id=$1 GROUP BY q.id ORDER BY scans DESC,q.created_at DESC",[req.user.id]);res.json(rows);
}));
app.get("/api/reports/web",auth,asyncRoute(async(req,res)=>{
 const {rows}=await pool.query("SELECT e.event_name,e.page_url,e.device,e.created_at FROM web_events e JOIN tracked_sites s ON s.id=e.site_id WHERE s.owner_id=$1 ORDER BY e.created_at DESC LIMIT 50",[req.user.id]);res.json(rows);
}));

// Public QR redirect endpoint. Slugs are random and not sequential.
app.get("/r/:slug",asyncRoute(async(req,res)=>{
 const {rows}=await pool.query("SELECT id,destination_url,enabled FROM qr_codes WHERE slug=$1",[req.params.slug]);
 const qr=rows[0];if(!qr||!qr.enabled)return res.status(404).send("This QR code is unavailable.");
 const {device,browser}=deviceBrowser(req.get("user-agent")||"");
 await pool.query("INSERT INTO scan_events(qr_code_id,device,browser,referrer) VALUES($1,$2,$3,$4)",[qr.id,device,browser,(req.get("referer")||"").slice(0,500)]);
 res.set("Cache-Control","no-store");res.redirect(302,qr.destination_url);
}));

// Anonymous website event ingestion. Validates that the page hostname matches the registered site.
app.post("/api/track",asyncRoute(async(req,res)=>{
 const p=z.object({site_id:z.string().uuid(),event_name:z.string().min(1).max(60),event_label:z.string().max(120).optional(),page_url:z.string().url().max(1500),referrer:z.string().max(1000).optional(),device:z.string().max(30).optional(),browser:z.string().max(30).optional(),session_id:z.string().max(100).optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"Invalid event payload."});
 let hostname;try{hostname=new URL(p.data.page_url).hostname.toLowerCase().replace(/^www\./,"")}catch{return res.status(400).json({error:"Invalid page URL."})}
 const {rows}=await pool.query("SELECT id,domain FROM tracked_sites WHERE id=$1",[p.data.site_id]);const site=rows[0];
 if(!site||hostname!==site.domain.toLowerCase().replace(/^www\./,""))return res.status(403).json({error:"Website domain does not match registered property."});
 await pool.query("INSERT INTO web_events(site_id,event_name,event_label,page_url,referrer,device,browser,session_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",[site.id,p.data.event_name,p.data.event_label||"",p.data.page_url,p.data.referrer||"",p.data.device||"",p.data.browser||"",p.data.session_id||""]);
 res.status(202).json({ok:true});
}));

app.use((err,req,res,next)=>{console.error(err);res.status(500).json({error:"Server error. Check backend logs."})});
app.listen(PORT,()=>console.log(`VISION TRACK API listening on ${PORT}`));
