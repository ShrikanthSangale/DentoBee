const assert = require('node:assert/strict');
const base=(process.env.DENTOBEE_TEST_API || 'http://localhost:8080') + '/api/v1';
const stamp=Date.now();
const today=new Date(stamp + 19800000).toISOString().slice(0, 10);
const password='Dev-check-password!123';
function client() {
  let cookie='';
  return async (path,method='GET',body,expected=200)=>{
    const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json','X-DentoBee-Request':'DentoBee',cookie},body:body===undefined?undefined:JSON.stringify(body)});
    if(response.headers.has('set-cookie')) cookie=response.headers.get('set-cookie').split(';')[0];
    const text=await response.text();
    if (Array.isArray(expected)) {
      assert.ok(expected.includes(response.status), method+' '+path+' '+text);
      return response.status;
    }
    assert.equal(response.status,expected,method+' '+path+' '+text);
    return text ? JSON.parse(text) : undefined;
  };
}
(async()=>{
  const owner=client(), outsider=client(), receptionist=client();
  const register=(call, suffix)=>call('/register','POST',{name:'Dr. Test',clinic:'API Smoke Clinic '+suffix,timezone:'Asia/Kolkata',email:suffix+stamp+'@example.test',password});
  const account=await register(owner,'owner');
  await register(outsider,'outside');
  await owner('/clinic','PUT',{name:'API Smoke Clinic',timezone:'Asia/Kolkata',phone:'55501000001',email:'clinic@example.test',days:'Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday',open:'09:00',close:'17:00'});
  const invite=await owner('/team/invitations','POST',{name:'Front Desk',email:'desk'+stamp+'@example.test',role:'receptionist'});
  const token=invite.path.split('=')[1];
  await receptionist('/invite/accept','POST',{token,password});
  await owner('/team','GET');
  const patient=await receptionist('/patients','POST',{name:'First Test Patient',phone:'55501000002',details:{referral:'Test'}});
  await owner('/patients','POST',{name:'Duplicate',phone:'555-010-00002'},409);
  await owner('/patients/'+patient.id+'/history','PUT',{allergies:'Test data'});
  const restricted=await receptionist('/patients/'+patient.id);
  assert.equal(restricted.history,null);
  assert.equal(restricted.activity,undefined);
  await receptionist('/patients/'+patient.id+'/history','PUT',{allergies:'Rejected'},403);
  await outsider('/patients/'+patient.id,'GET',undefined,404);
  await outsider('/appointments','POST',{doctor:account.id,patient:patient.id,status:'Requested'},400);
  assert.equal((await owner('/patients?registeredFrom=2026-01-01&sort=recent')).length,1);
  const doctor=(await owner('/team')).find(member=>member.role==='owner');
  const clinician=client();
  const dentistInvite=await owner('/team/invitations','POST',{name:'Second Clinician',email:'dentist'+stamp+'@example.test',role:'dentist'});
  await clinician('/invite/accept','POST',{token:dentistInvite.path.split('=')[1],password});
  const dentist=(await owner('/team')).find(member=>member.role==='dentist');
  const appointment={doctor:doctor.id,patient:patient.id,start:today+'T10:00',end:today+'T10:30',arrivalTime:'09:45',chair:'A',status:'Confirmed',reason:'Consultation'};
  await owner('/appointments','POST',{...appointment,arrivalTime:'10:15'},400);
  const first=await owner('/appointments','POST',appointment);
  await owner('/appointments','POST',appointment,409);
  await owner('/appointments','POST',{...appointment,doctor:dentist.id,chair:' a '},409);
  const concurrent={...appointment,start:today+'T12:00',end:today+'T12:30'};
  assert.deepEqual((await Promise.all([
    owner('/appointments','POST',concurrent,[200,409]),
    owner('/appointments','POST',concurrent,[200,409]),
  ])).sort(),[200,409]);
  await owner('/appointments','POST',{...appointment,start:today+'T18:00',end:today+'T18:30'},400);
  await receptionist('/appointments/'+first.id+'/status','PATCH',{status:'Checked in'});
  await owner('/appointments/'+first.id+'/status','PATCH',{status:'Completed'});
  const schedule=await owner('/appointments?from='+today+'&to='+today);
  assert.equal(schedule[0].status,'Completed');
  assert.equal(JSON.parse(schedule[0].details).arrivalTime,'09:45');
  const dash=await owner('/dashboard?from='+today+'&to='+today);
  assert.equal(dash.patients.active_patients,1);
  assert.equal(dash.statuses.find(item=>item.status==='Completed').count,1);
  await receptionist('/waitlist','POST',{patient:patient.id,notes:'Afternoon'});
  const waiting=await receptionist('/waitlist');
  await receptionist('/waitlist/'+waiting[0].id,'DELETE');
  await owner('/patients/'+patient.id+'/consents','POST',{kind:'Communications',version:'1',granted:true});
  assert.equal((await owner('/patients/'+patient.id)).consents.length,1);
  await receptionist('/patients/'+patient.id+'/export','POST',undefined,403);
  assert.equal((await owner('/patients/'+patient.id+'/export','POST')).id,patient.id);
  const branch=await owner('/clinic/locations','POST',{name:'API Smoke Branch',timezone:'Asia/Kolkata'});
  const weeklyHours=Object.fromEntries(['MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'].map(day=>[day,null]));
  await receptionist('/clinic/hours','PUT',{weeklyHours,holidays:[today]},403);
  await owner('/clinic/hours','PUT',{weeklyHours,holidays:[today]});
  const blocked=await owner('/appointments','POST',{...appointment,start:today+'T15:00',end:today+'T15:30'},400);
  assert.match(blocked.message,/holiday/);
  const tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
  const closed=await owner('/appointments','POST',{...appointment,start:tomorrow+'T15:00',end:tomorrow+'T15:30'},400);
  assert.match(closed.message,/closed on this day/);
  assert.equal((await owner('/appointments?from='+today+'&to='+today)).length,2);
  await outsider('/session/clinic/'+branch.id,'POST',undefined,403);
  await owner('/session/clinic/'+branch.id,'POST');
  await owner('/patients/'+patient.id,'GET',undefined,404);
  await owner('/session/clinic/'+account.id,'POST');
  assert.equal((await owner('/patients/'+patient.id)).id,patient.id);
  await owner('/logout','POST');
  await owner('/session','GET',undefined,401);
  console.log('API checks passed: invitations, authorization, isolation, duplicates, history, conflict prevention, dashboard, waitlist, consent, and session revocation.');
})().catch(error=>{console.error(error);process.exitCode=1});
