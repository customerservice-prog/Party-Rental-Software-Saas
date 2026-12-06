"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {driverQrMatrix} from "@/lib/driverQr";
export default function DriverInvite({slug,canManage}:{slug:string;canManage:boolean}){
 const [origin,setOrigin]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>setOrigin(window.location.origin),[]);
 const path="/driver/login?business="+encodeURIComponent(slug),url=origin?origin+path:"";
 const matrix=useMemo(()=>url?driverQrMatrix(url):null,[url]);
 const shape=useMemo(()=>matrix?.flatMap((row,y)=>row.map((black,x)=>black?"M"+(x+4)+" "+(y+4)+"h1v1h-1z":"")).join("")||"",[matrix]);
 async function copy(){try{if(!url||!navigator.clipboard)throw Error();await navigator.clipboard.writeText(url);setNotice("Driver sign-in link copied.");}catch{setNotice("Copy the link from the driver sign-in page.");}}
 return <section className="delivery-driver-card"><div className="delivery-driver-qr">{matrix?<svg viewBox="0 0 49 49" role="img" aria-label="QR code for this company's driver sign-in" shapeRendering="crispEdges"><rect width="49" height="49" fill="#fff"/><path d={shape} fill="#000"/></svg>:<div className="delivery-qr-fallback">Driver sign-in link below</div>}</div><div><h2>Driver App</h2><p>Have drivers scan this QR code with their phone camera to open this business's driver sign-in. Drivers enter their own PIN to view assigned stops, customer details and fulfillment actions.</p><div className="delivery-driver-links"><a href={path} target="_blank" rel="noreferrer">Open Driver App →</a>{canManage&&<Link href="/dashboard/drivers">Manage Drivers (names and PINs) →</Link>}<button type="button" onClick={copy} disabled={!url}>Copy driver link</button></div>{notice&&<p role="status">{notice}</p>}</div></section>;
}
