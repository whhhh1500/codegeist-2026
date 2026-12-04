import subprocess, os, json
V='/workspace/earn/codegeist/video'; T='/workspace/earn/tmp'
PIPER=T+'/ttsvenv/bin/piper'; M=T+'/piper_voices/en_US-lessac-medium.onnx'
durs=[4,33,16,32,11,22]
vo=[
 "ApprovalPilot. Approval briefs for Jira Service Management.",
 "Approvers in finance, HR or IT rarely live in Jira, so requests stall. ApprovalPilot gives them one queue of every approval waiting on them, sorted by risk. The counters show what is pending, what needs review, what looks approvable, what needs more detail, and what is past its service level.",
 "APRV-19 is an eight thousand five hundred dollar laptop. The policy says the CFO must approve above five thousand, and the CFO is not an approver. It is also twice the median of similar requests, and a similar one was declined.",
 "APRV-20, a Figma renewal for three thousand nine hundred dollars, fits the manager band. The brief quotes the Confluence policy page and links to it, so the approver can decide with confidence.",
 "APRV-21 has no amount and too little detail. One click asks the requester first.",
 "Going on leave? Cover my queue lets you name a teammate and an end date. ApprovalPilot adds them as an approver until you are back. Built on Forge, it runs on Atlassian.",
]
os.makedirs(T+'/vo',exist_ok=True); parts=[]
for i,(d,t) in enumerate(zip(durs,vo)):
  w=f'{T}/vo/raw{i}.wav'
  subprocess.run([PIPER,'-m',M,'-f',w,'--length_scale','0.95'],input=t.encode(),check=True,capture_output=True)
  L=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',w],capture_output=True,text=True).stdout)
  tempo=max(1.0,(L+0.3)/d)
  print(i,'seg',d,'speech',round(L,2),'tempo',round(tempo,2))
  o=f'{T}/vo/seg{i}.wav'
  subprocess.run(['ffmpeg','-y','-v','error','-i',w,'-af',f'atempo={tempo:.3f},adelay=150|150,apad,atrim=0:{d}','-ar','48000','-ac','2',o],check=True)
  parts.append(o)
open(T+'/vo/list.txt','w').write(''.join(f"file '{p}'\n" for p in parts))
subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i',T+'/vo/list.txt','-c','pcm_s16le',T+'/vo/full.wav'],check=True)
subprocess.run(['ffmpeg','-y','-v','error','-i',V+'/approvalpilot_demo_v1.mp4','-i',T+'/vo/full.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-shortest',V+'/approvalpilot_demo_v2.mp4'],check=True)
json.dump(vo,open(V+'/vo_v2.json','w'),indent=1)
print(subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_type,duration','-of','csv=p=0',V+'/approvalpilot_demo_v2.mp4'],capture_output=True,text=True).stdout)
