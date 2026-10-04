"""NEXUS reactive compute worker: Qwen GPU + MORPH/HBAG CPU + optional GPU1 critic."""
from __future__ import annotations
import asyncio, os, subprocess, tempfile, time
from pathlib import Path
from typing import Any
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="NEXUS Reactive Compute Worker", version="0.1.0")
QWEN_MODEL=os.getenv("QWEN_MODEL","Qwen/Qwen2.5-7B-Instruct"); QWEN_DEVICE=os.getenv("QWEN_DEVICE","cuda:0")
MORPH_BIN=os.getenv("MORPH_BIN","./morph_v15"); HBAG_PYTHONPATH=os.getenv("HBAG_PYTHONPATH","")
RERANK_MODEL=os.getenv("RERANK_MODEL",""); RERANK_DEVICE=os.getenv("RERANK_DEVICE","cuda:1")
MAX_NEW_TOKENS=int(os.getenv("QWEN_MAX_NEW_TOKENS","768"))
_tokenizer=None; _model=None

class Graph(BaseModel):
    vertices:int=Field(ge=0); edges:list[tuple[int,int]]=[]
class CSR(BaseModel):
    indptr:list[int]; indices:list[int]; values:list[float]; rows:int=Field(ge=0); cols:int=Field(ge=0); features:list[list[float]]=[]
class RunRequest(BaseModel):
    prompt:str=Field(min_length=1); graph:Graph|None=None; csr:CSR|None=None; options:dict[str,Any]={}

def load_qwen():
    global _tokenizer,_model
    if _model is not None: return _tokenizer,_model
    import torch
    from transformers import AutoModelForCausalLM,AutoTokenizer,BitsAndBytesConfig
    if not torch.cuda.is_available(): raise RuntimeError("Qwen worker requires CUDA.")
    _tokenizer=AutoTokenizer.from_pretrained(QWEN_MODEL)
    quant=BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type="nf4",bnb_4bit_use_double_quant=True,bnb_4bit_compute_dtype=torch.float16)
    _model=AutoModelForCausalLM.from_pretrained(QWEN_MODEL,quantization_config=quant,device_map={"":QWEN_DEVICE},torch_dtype=torch.float16)
    return _tokenizer,_model

def qwen_generate(prompt:str)->dict[str,Any]:
    import torch
    tok,model=load_qwen()
    messages=[{"role":"system","content":"You are the NEXUS generation worker. Propose candidates only; never claim authority or verification without evidence."},{"role":"user","content":prompt}]
    text=tok.apply_chat_template(messages,tokenize=False,add_generation_prompt=True)
    inputs=tok(text,return_tensors="pt").to(model.device); t0=time.perf_counter()
    with torch.inference_mode():
        out=model.generate(**inputs,max_new_tokens=MAX_NEW_TOKENS,do_sample=False,temperature=0.0,pad_token_id=tok.eos_token_id)
    answer=tok.decode(out[0][inputs["input_ids"].shape[1]:],skip_special_tokens=True)
    return {"ok":True,"model":QWEN_MODEL,"device":QWEN_DEVICE,"latency_ms":round((time.perf_counter()-t0)*1000,2),"text":answer}

def graph_to_gph(graph:Graph,path:Path)->None:
    seen=set(); edges=[]
    for u,v in graph.edges:
        if u==v: continue
        a,b=sorted((int(u),int(v)))
        if a<0 or b>=graph.vertices or (a,b) in seen: continue
        seen.add((a,b)); edges.append((a,b))
    with path.open("w",encoding="utf-8") as f:
        f.write(f"p edge {graph.vertices} {len(edges)}\n")
        for u,v in edges: f.write(f"e {u+1} {v+1}\n")

def morph_solve(graph:Graph|None)->dict[str,Any]:
    if graph is None: return {"ok":False,"skipped":True,"reason":"no graph supplied"}
    if not Path(MORPH_BIN).exists(): return {"ok":False,"skipped":True,"reason":"MORPH binary not found: "+MORPH_BIN}
    with tempfile.TemporaryDirectory(prefix="nexus-morph-") as td:
        gph=Path(td)/"input.gph"; graph_to_gph(graph,gph); t0=time.perf_counter()
        p=subprocess.run([MORPH_BIN,str(gph),"50","1"],text=True,capture_output=True,timeout=5,check=False)
        return {"ok":p.returncode==0,"latency_ms":round((time.perf_counter()-t0)*1000,2),"returncode":p.returncode,"raw":p.stdout.strip().splitlines()[-1] if p.stdout.strip() else "","stderr":p.stderr[-2000:]}

def hbag_spmm(csr:CSR|None)->dict[str,Any]:
    if csr is None or not csr.features: return {"ok":False,"skipped":True,"reason":"no CSR/features supplied"}
    try:
        import sys
        if HBAG_PYTHONPATH and HBAG_PYTHONPATH not in sys.path: sys.path.insert(0,HBAG_PYTHONPATH)
        import hbag
        from scipy.sparse import csr_matrix
        A=csr_matrix((np.asarray(csr.values,np.float32),np.asarray(csr.indices,np.int64),np.asarray(csr.indptr,np.int64)),shape=(csr.rows,csr.cols))
        B=np.asarray(csr.features,np.float32); t0=time.perf_counter()
        C,state=hbag.spmm_hbag_adaptive(A,B,return_state=True)
        return {"ok":True,"latency_ms":round((time.perf_counter()-t0)*1000,2),"shape":list(C.shape),"term_u":state.TERM_U,"schedule_mode":state.schedule_mode,"chunk":state.chunk,"nnz_cv":state.nnz_cv}
    except Exception as exc: return {"ok":False,"skipped":True,"reason":str(exc)}

def optional_rerank(prompt:str,candidate:str)->dict[str,Any]:
    if not RERANK_MODEL: return {"ok":False,"skipped":True,"reason":"RERANK_MODEL not configured"}
    return {"ok":False,"skipped":True,"reason":"Reranker adapter reserved until a validated scoring model is benchmarked.","model":RERANK_MODEL,"device":RERANK_DEVICE}

async def run_all(req:RunRequest)->dict[str,Any]:
    loop=asyncio.get_running_loop(); t0=time.perf_counter()
    qwen_task=loop.run_in_executor(None,qwen_generate,req.prompt)
    morph_task=loop.run_in_executor(None,morph_solve,req.graph)
    hbag_task=loop.run_in_executor(None,hbag_spmm,req.csr)
    qwen,morph,hbag=await asyncio.gather(qwen_task,morph_task,hbag_task)
    rerank=await loop.run_in_executor(None,optional_rerank,req.prompt,qwen.get("text",""))
    return {"ok":True,"architecture":{"reactive":True,"parallel_stage":["qwen","morph","hbag"],"qwen_device":QWEN_DEVICE,"reranker_device":RERANK_DEVICE if RERANK_MODEL else None,"cpu_workers":["morph","hbag"]},"qwen":qwen,"morph":morph,"hbag":hbag,"rerank":rerank,"evidence":{"total_latency_ms":round((time.perf_counter()-t0)*1000,2),"claim_policy":"worker output is evidence/candidate data, not promotion authority"}}

@app.get("/health")
async def health(): return {"ok":True,"service":"nexus-reactive-compute","qwen_model":QWEN_MODEL}

@app.post("/run")
async def run(req:RunRequest):
    try: return await run_all(req)
    except Exception as exc: raise HTTPException(status_code=500,detail=str(exc)) from exc
