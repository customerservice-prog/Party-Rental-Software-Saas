"use client";
import {useRouter} from "next/navigation";
import {useTransition} from "react";
export default function MarketingRefresh(){const router=useRouter(),[pending,start]=useTransition();return <button type="button" className="marketing-hero-button secondary" disabled={pending} onClick={()=>start(()=>router.refresh())}>{pending?"Refreshing…":"Refresh"}</button>}
