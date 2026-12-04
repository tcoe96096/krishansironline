import test from 'node:test';
import assert from 'node:assert/strict';
import {readStorageCopy} from './hosted-storage-custom-restore.mjs';
test('extracts only database storage metadata COPY records',()=>{
 const buckets=Buffer.from('SET x = y;\nCOPY storage.buckets (id, name, public) FROM stdin;\nmedia\tmedia\tf\n\\.\nSELECT 99;\n');
 assert.deepEqual(readStorageCopy(buckets,'buckets'),['media']);
 const objects=Buffer.from('COPY storage.objects (id, bucket_id, name, metadata) FROM stdin;\n1\tmedia\tfile.pdf\t{"size":12}\n\\.\nSELECT 99;\n');
 assert.deepEqual(readStorageCopy(objects,'objects'),[{bucket:'media',key:'file.pdf',size:'12'}]);
});
test('rejects invalid or truncated COPY metadata',()=>{
 assert.throws(()=>readStorageCopy(Buffer.from('COPY storage.objects (id, name) FROM stdin;\n1\tfile\n\\.\n'),'objects'));
 assert.throws(()=>readStorageCopy(Buffer.from('COPY storage.buckets (id) FROM stdin;\nmedia\n'),'buckets'));
 assert.throws(()=>readStorageCopy(Buffer.from('COPY storage.buckets (id) FROM stdin;\nmedia\\z\n\\.\n'),'buckets'));
});

test('optional MIME extraction preserves default pairing semantics',()=>{
 const objects=Buffer.from('COPY storage.objects (id, bucket_id, name, metadata) FROM stdin;\n1\tmedia\tfile.png\t{"size":12,"mimetype":"image/png"}\n\\.\n');
 assert.deepEqual(readStorageCopy(objects,'objects',{includeMime:true}),[{bucket:'media',key:'file.png',size:'12',mime:'image/png'}]);
});

test('custom metadata extracted only with explicit option',()=>{
 const objects=Buffer.from('COPY storage.objects (id, bucket_id, name, metadata, user_metadata) FROM stdin;\n1\tmedia\tfile.png\t{"size":12,"mimetype":"image/png"}\t{"tag":"sample"}\n\\.\n');
 assert.deepEqual(readStorageCopy(objects,'objects',{includeMime:true,includeCustom:true}),[{bucket:'media',key:'file.png',size:'12',mime:'image/png',custom:{tag:'sample'}}]);
});
