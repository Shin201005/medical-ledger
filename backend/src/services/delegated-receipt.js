import { Interface, id, zeroPadValue } from 'ethers';
// Bộ chuyển đổi tương thích hẹp cho DelegationManager đã ghi nhận trên Sepolia.
// Mọi mạng, wrapper, batch và chế độ thực thi khác vẫn bị từ chối.
export const managerAddress = '0xdb9b1e94b5b69df7e401ddbede43491141047db3';
export const managerInterface = new Interface(['function redeemDelegations(bytes[],bytes32[],bytes[])']);
const events = new Interface([
 'event RoleChanged(address indexed wallet,uint8 role,bool enabled)',
 'event WalletScopeChanged(address indexed wallet,bytes32 scope)',
 'event RecordIssued(bytes32 indexed codeHash,bytes32 recordHash,address indexed issuer,string ipfsCid)',
 'event ConsentGranted(bytes32 indexed codeHash,address indexed doctor,uint64 expiresAt)',
 'event RecordInvalidated(bytes32 indexed codeHash,address indexed inspector)',
]);
const redeemed = id('RedeemedDelegation(address,address,(address,address,bytes32,(address,bytes,bytes)[],uint256,bytes))');
const equal = (a,b) => String(a).toLowerCase() === String(b).toLowerCase();
export function delegatedCallMatches(op, tx, receipt, wallet, contractInterface) {
 try {
  if (Number(op.chainId)!==11155111 || Number(tx.chainId)!==11155111 || !equal(tx.to,managerAddress) || !equal(tx.from,wallet) || tx.value!==0n || receipt.status!==1) return false;
  const parsed=managerInterface.parseTransaction({data:tx.data});
  if (parsed.name!=='redeemDelegations') return false;
  const [contexts,modes,calls]=parsed.args;
  if (contexts.length!==1 || modes.length!==1 || calls.length!==1 || BigInt(modes[0])!==0n) return false;
  const packed=calls[0];
  // Thực thi đơn theo ERC-7579: ghép target (20 byte), value (32 byte), calldata.
  if (packed.length<106 || !equal('0x'+packed.slice(2,42),op.to) || BigInt('0x'+packed.slice(42,106))!==0n || !equal('0x'+packed.slice(106),op.data)) return false;
  const walletTopic=zeroPadValue(wallet,32);
  const proofs=receipt.logs.filter(l=>!l.removed && equal(l.address,managerAddress) && equal(l.topics?.[0],redeemed) && equal(l.topics?.[1],walletTopic) && equal(l.topics?.[2],walletTopic));
  if (proofs.length!==1) return false;
  const call=contractInterface.parseTransaction({data:op.data}), args=call.args;
  const expected={setHospitalRole:'WHITELIST',setInspectorRole:'WHITELIST',setWalletScope:'SCOPE',issueMedicalRecord:'ISSUE',grantDoctorAccess:'GRANT',revokeDoctorAccess:'REVOKE',invalidateRecord:'INVALIDATE'};
  if(expected[call.name]!==op.kind) return false;
  const logs=receipt.logs.filter(l=>!l.removed && equal(l.address,op.to)).map(l=>{try{return events.parseLog(l);}catch{return null;}}).filter(Boolean);
  // Từ chối giao dịch registry phát sinh nhiều sự kiện gây mơ hồ thay vì chấp nhận một phần khớp.
  if(logs.length!==1) return false;
  const e=logs[0],a=e.args;
  switch(call.name){
   case 'setHospitalRole':case 'setInspectorRole':return e.name==='RoleChanged' && equal(a[0],args[0]) && a[1]===BigInt(call.name==='setHospitalRole'?1:2) && a[2]===args[1];
   case 'setWalletScope':return e.name==='WalletScopeChanged' && equal(a[0],args[0]) && equal(a[1],args[1]);
   case 'issueMedicalRecord':return e.name==='RecordIssued' && equal(a[0],args[0]) && equal(a[1],args[1]) && equal(a[2],wallet) && a[3]===args[3];
   case 'grantDoctorAccess':return e.name==='ConsentGranted' && equal(a[0],args[0]) && equal(a[1],args[1]) && a[2]>0n;
   case 'revokeDoctorAccess':return e.name==='ConsentGranted' && equal(a[0],args[0]) && equal(a[1],args[1]) && a[2]===0n;
   case 'invalidateRecord':return e.name==='RecordInvalidated' && equal(a[0],args[0]) && equal(a[1],wallet);
   default:return false;
  }
 }catch{return false;}
}
