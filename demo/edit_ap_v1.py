import subprocess, os
os.chdir('/workspace/earn/codegeist/video')
RAW='raw_20261204_062149.mp4'
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
segs=[
 (25,58,'One queue of every JSM approval waiting on you, sorted by risk|Counts: pending, need review, approvable, ask requester, past SLA'),
 (77,93,'APRV-19  MacBook Pro $8,500: Review before acting|Policy says CFO above $5,000, CFO is not an approver. 2x median. Similar request declined.'),
 (93,125,'APRV-20  Figma renewal $3,900: Looks approvable under policy|Manager band covered by an assigned approver. Brief cites the Confluence policy page.'),
 (132,143,'APRV-21  "Buy office monitors": Ask the requester first|No amount and too little detail. One click asks the requester.'),
 (158,180,'Out of office? Cover my queue|Name a teammate and an end date. ApprovalPilot adds them as approver until then.'),
]
def esc(t): return t.replace('\\','\\\\').replace(':','\\:').replace("'","\u2019").replace('%','\\%').replace(',','\\,')
parts=[]
# title card
subprocess.run(['ffmpeg','-y','-v','error','-f','lavfi','-i','color=c=0x0C66E4:s=1920x1080:d=4:r=30','-vf',
 f"drawtext=fontfile={FONT}:text='ApprovalPilot':fontsize=110:fontcolor=white:x=(w-tw)/2:y=380,drawtext=fontfile={FONT}:text='{esc('Approval briefs for Jira Service Management, built on Forge')}':fontsize=44:fontcolor=white:x=(w-tw)/2:y=540,drawtext=fontfile={FONT}:text='Codegeist 2026':fontsize=36:fontcolor=white@0.85:x=(w-tw)/2:y=640",
 '-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','seg0.mp4'],check=True)
parts.append('seg0.mp4')
for i,(s,e,cap) in enumerate(segs,1):
  l1,l2=cap.split('|')
  vf=(f"drawbox=x=0:y=ih-150:w=iw:h=150:color=black@0.72:t=fill,"
      f"drawtext=fontfile={FONT}:text='{esc(l1)}':fontsize=46:fontcolor=white:x=(w-tw)/2:y=h-135,"
      f"drawtext=fontfile={FONT}:text='{esc(l2)}':fontsize=32:fontcolor=0xDDDDDD:x=(w-tw)/2:y=h-68")
  out=f'seg{i}.mp4'
  subprocess.run(['ffmpeg','-y','-v','error','-ss',str(s),'-to',str(e),'-i',RAW,'-vf',vf,'-r','30','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','20','-an',out],check=True)
  parts.append(out)
open('concat.txt','w').write(''.join(f"file '{p}'\n" for p in parts))
subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i','concat.txt','-c','copy','approvalpilot_demo_v1.mp4'],check=True)
print(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0','approvalpilot_demo_v1.mp4'],capture_output=True,text=True).stdout)
