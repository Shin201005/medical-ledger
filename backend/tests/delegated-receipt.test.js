import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Interface,id,zeroPadValue,concat} from 'ethers';
import {delegatedCallMatches as match,managerAddress,managerInterface as manager} from '../src/services/delegated-receipt.js';
const wallet='0xC12dBAffCB7EA03a4b204aEb53e84892Fc110E33',target='0xEC66B2B2d55Bb7001a5F392aDC70E69d0Bb588f7',contract='0xa8122e42052ef863c4c54062Fa0374eb6E522deC';
const abi=new Interface(['function setHospitalRole(address,bool)','function setInspectorRole(address,bool)','function setWalletScope(address,bytes32)','function issueMedicalRecord(bytes32,bytes32,address,string)','function grantDoctorAccess(bytes32,address,uint64)','function revokeDoctorAccess(bytes32,address)','function invalidateRecord(bytes32)','event RoleChanged(address indexed wallet,uint8 role,bool enabled)','event WalletScopeChanged(address indexed wallet,bytes32 scope)','event RecordIssued(bytes32 indexed codeHash,bytes32 recordHash,address indexed issuer,string ipfsCid)','event ConsentGranted(bytes32 indexed codeHash,address indexed doctor,uint64 expiresAt)','event RecordInvalidated(bytes32 indexed codeHash,address indexed inspector)']);
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/sepolia-delegated-revoke.json',import.meta.url)));
function example(method='setHospitalRole',args=[target,false],kind='WHITELIST',event='RoleChanged',values=[target,1,false]){
 const op={to:contract,data:abi.encodeFunctionData(method,args),chainId:11155111,kind};
 const packed=concat([contract,zeroPadValue('0x00',32),op.data]);
 const tx={from:wallet,to:managerAddress,chainId:11155111,value:0n,data:manager.encodeFunctionData('redeemDelegations',[['0x'],['0x'+'00'.repeat(32)],[packed]])};
 const encoded=abi.encodeEventLog(abi.getEvent(event),values);
 const receipt={status:1,logs:[{address:contract,...encoded},{address:managerAddress,topics:[id('RedeemedDelegation(address,address,(address,address,bytes32,(address,bytes,bytes)[],uint256,bytes))'),zeroPadValue(wallet,32),zeroPadValue(wallet,32)],data:'0x'}]};
 return {op,tx,receipt};
}
const run=x=>match(x.op,x.tx,x.receipt,wallet,abi);
test('Captured Sepolia input: exact revoke accepted; opposite grant rejected',()=>{const x=example();x.tx.data=fixture.input;assert.equal(run(x),true);x.op.data=abi.encodeFunctionData('setHospitalRole',[target,true]);assert.equal(run(x),false);});
for(const [name,mutate] of [
 ['wrong sender',x=>x.tx.from=target],['wrong manager',x=>x.tx.to=target],['wrong chain',x=>x.tx.chainId=31337],['wrong op chain',x=>x.op.chainId=31337],['nonzero outer value',x=>x.tx.value=1n],['reverted receipt',x=>x.receipt.status=0],['missing logs',x=>x.receipt.logs=[]],['forged registry log address',x=>x.receipt.logs[0].address=target],['wrong root delegator',x=>x.receipt.logs[1].topics[1]=zeroPadValue(target,32)],['wrong redeemer',x=>x.receipt.logs[1].topics[2]=zeroPadValue(target,32)],['missing delegation proof',x=>x.receipt.logs.pop()],['ambiguous registry events',x=>x.receipt.logs.push(x.receipt.logs[0])],['removed event',x=>x.receipt.logs[0].removed=true],['wrong operation kind',x=>x.op.kind='GRANT'],['malformed calldata',x=>x.tx.data='0x1234'],['wrong target',x=>x.op.to=target],['opposite role event',x=>Object.assign(x.receipt.logs[0],abi.encodeEventLog(abi.getEvent('RoleChanged'),[target,1,true]))]
])test('reject '+name,()=>{const x=example();mutate(x);assert.equal(run(x),false);});
for(const [name,modes,calls] of [['batch',['0x'+'00'.repeat(32)],['0x','0x']],['nonzero mode',['0x'+'01'.repeat(32)],['0x']],['empty',[],[]]])test('reject '+name,()=>{const x=example();x.tx.data=manager.encodeFunctionData('redeemDelegations',[['0x'],modes,calls]);assert.equal(run(x),false);});
const b='0x'+'12'.repeat(32),c='0x'+'34'.repeat(32);
for(const [method,args,kind,event,values] of [
 ['setHospitalRole',[target,true],'WHITELIST','RoleChanged',[target,1,true]],['setInspectorRole',[target,true],'WHITELIST','RoleChanged',[target,2,true]],['setWalletScope',[target,b],'SCOPE','WalletScopeChanged',[target,b]],['issueMedicalRecord',[b,c,target,'bafy-synthetic'],'ISSUE','RecordIssued',[b,c,wallet,'bafy-synthetic']],['grantDoctorAccess',[b,target,3600],'GRANT','ConsentGranted',[b,target,123456]],['revokeDoctorAccess',[b,target],'REVOKE','ConsentGranted',[b,target,0]],['invalidateRecord',[b],'INVALIDATE','RecordInvalidated',[b,wallet]]])test('accept exact single '+method,()=>assert.equal(run(example(method,args,kind,event,values)),true));
