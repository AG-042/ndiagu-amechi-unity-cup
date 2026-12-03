"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function AutoUpdates({ edition, revision }: { edition:string; revision:number }) {
  const router=useRouter();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let checking=false;
    async function check(){
      if(document.visibilityState!=="visible"||checking)return;
      checking=true;
      try{
        const response=await fetch(`/api/tournament/?edition=${encodeURIComponent(edition)}`,{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])});
        if(!response.ok)throw new Error("Unavailable");
        const data=await response.json();
        if(typeof data.data_revision!=="number")throw new Error("Invalid snapshot");
        setFailed(false);
        if(data.data_revision!==revision)router.refresh();
      }catch{if(!controller.signal.aborted)setFailed(true);}
      finally{checking=false;}
    }
    const interval=setInterval(check,30000);
    document.addEventListener("visibilitychange",check);
    return()=>{controller.abort();clearInterval(interval);document.removeEventListener("visibilitychange",check);};
  },[edition,revision,router]);
  return <span className="auto-update-status" role="status">{failed?"Connection interrupted. Showing the last loaded snapshot.":"Updates automatically every 30 seconds"}</span>;
}
