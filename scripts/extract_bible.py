#!/usr/bin/env python3
"""Extract a searchable reader package from an authorized local Bible PDF.
No network access. Preserves source page numbers, text spans, outline hierarchy,
link rectangles and internal destinations. Never commits the input or output.
Usage: python scripts/extract_bible.py INPUT.pdf OUTPUT.json.gz
Requires PyMuPDF (pip install pymupdf).
"""
import argparse, collections, gzip, hashlib, json, re
from pathlib import Path
import fitz

def compact(s): return re.sub(r'\s+', '', s)
def box(r): return [round(float(x),2) for x in r]
def extract(path):
    doc=fitz.open(path)
    outline=[{'level':level,'title':title,'page':page} for level,title,page in doc.get_toc()]
    books=[]; book=None; testament='old'
    for entry in outline:
        level,title,page=entry['level'],entry['title'],entry['page']
        if level==1 and 'New Testament' in title: testament='new'
        if level<=2: book=None
        if level==3 and re.search(r'[A-Za-z]',title):
            book={'id':len(books)+1,'name':title.split()[0],'title':title,'testament':testament,'page':page,'chapters':[]}
            books.append(book)
        elif book and level>=4 and re.fullmatch(r'\d+', title.strip()):
            book['chapters'].append({'chapter':int(title),'page':page})
    pages=[];counts=collections.Counter()
    for i,p in enumerate(doc,1):
        blocks=[]
        for b in p.get_text('dict',flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)['blocks']:
            if 'lines' not in b: continue
            lines=[]
            for l in b['lines']:
                spans=[]
                for s in l['spans']:
                    if not s['text'].strip(): continue
                    color=s['color']; size=round(s['size'],2); t=s['text']
                    if s['bbox'][1]<35: kind='header'
                    elif color==5855577: kind='note'
                    elif size<=8.1 and re.fullmatch(r'\d+(?:[,，.．–—-]\d+)?[.．]?',compact(t)): kind='verse'
                    elif size<=8.1 and re.fullmatch(r'[①-⑳]+',t.strip()): kind='marker'
                    elif color==7384391: kind='heading'
                    else: kind='text'
                    spans.append([t,kind,box(s['bbox']),size,color,s['flags']])
                    counts[kind]+=1
                if spans: lines.append(spans)
            if lines: blocks.append(lines)
        links=[]
        for l in p.get_links():
            label=p.get_textbox(l['from']).strip()
            item={'rect':box(l['from']),'label':label}
            if l['kind']==fitz.LINK_GOTO and 0<=l['page']<len(doc):
                item.update(page=l['page']+1,to=box(l['to']))
                counts['internal_links']+=1
            elif l['kind']==fitz.LINK_URI:
                item['uri']=l['uri']; counts['external_links']+=1
            else: raise ValueError(f'Unsupported link on page {i}: {l}')
            links.append(item)
        pages.append({'size':box((p.rect.width,p.rect.height)),'blocks':blocks,'links':links})
    assert all(1<=o['page']<=len(pages) for o in outline)
    assert len(books)==73 and sum(b['testament']=='old' for b in books)==46
    assert all(b['chapters'] for b in books)
    return {'schema':'bible-scroll.reader.v1','edition':'简体中文思高版（用户提供 PDF）','source':{'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'pages':len(pages),'outline':len(outline),'links':counts['internal_links']+counts['external_links']},'books':books,'outline':outline,'pages':pages,'stats':dict(counts)}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('pdf',type=Path);ap.add_argument('out',type=Path);a=ap.parse_args()
    data=extract(a.pdf)
    with gzip.open(a.out,'wt',encoding='utf-8',compresslevel=6) as f: json.dump(data,f,ensure_ascii=False,separators=(',',':'))
    print(json.dumps({'source':data['source'],'books':len(data['books']),'chapters':sum(len(b['chapters']) for b in data['books']),'stats':data['stats'],'bytes':a.out.stat().st_size},ensure_ascii=False))
if __name__=='__main__':main()
