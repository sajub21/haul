import assert from 'node:assert/strict'; await import('../haul/lib.js');
const { fullUrl: u, isSizeTable, sizeLines, csv, folderName } = HAUL, K='https://ae-pic-a1.aliexpress-media.com/kf/';
assert.equal(u(K+'Sab.jpg_220x220q75.jpg_.avif'), K+'Sab.jpg'); assert.equal(u(K+'Sab.png'), K+'Sab.png');
assert.equal(u('//s.alicdn.com/@sc04/kf/Hx.jpg_960x960q80.jpg'), 'https://s.alicdn.com/@sc04/kf/Hx.jpg');
for (const bad of [K+'S8/60x60.jpg','https://s.alicdn.com/@img/imgextra/i3/a.png','https://evil.com/a.jpg','data:image/png;base64,x','']) assert.equal(u(bad), null);
assert.ok(isSizeTable([['Size','Bust'],['S','84'],['M','88']])); assert.ok(!isSizeTable([['Quantity (pieces)','1 - 1,000'],['Lead time (days)','15']]));
assert.deepEqual(sizeLines('S: Bust 84cm, Waist 66cm\nM: Bust 88cm, Waist 70cm'), [['Size','Bust','Waist'],['S','84cm','66cm'],['M','88cm','70cm']]);
assert.equal(csv([['=1+1','a,b'],['-5','"q"']]), "'=1+1,\"a,b\"\r\n-5,\"\"\"q\"\"\""); assert.equal(folderName('../A / "B"  c'), 'A B c'); console.log('lib ok');
