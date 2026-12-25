using { leave as db } from '../db/schema';

@path: '/odata/v4/leave'
@requires: 'Employee'
service LeaveService {
  @readonly
  @restrict: [
    {grant:'READ',to:'Employee',where:'owner = $user'},
    {grant:'READ',to:'Manager',where:'reviewer = $user'}
  ]
  entity Requests as projection on db.Requests;
  @readonly
  @restrict: [
    {grant:'READ',to:'Employee',where:'owner = $user'},
    {grant:'READ',to:'Manager',where:'reviewer = $user'}
  ]
  entity Events as projection on db.Events;
  type Profile {
    ID: String; displayName: String; team: String; manager: Boolean; allowance: Integer;
  }
  function profile() returns Profile;
  action submit(kind:String, startsOn:Date, endsOn:Date, reason:String) returns Requests;
  action revise(ID:UUID, revision:Integer, kind:String, startsOn:Date, endsOn:Date, reason:String) returns Requests;
  action comment(ID:UUID, revision:Integer, note:String) returns Requests;
  action withdraw(ID:UUID, revision:Integer, note:String) returns Requests;
  @requires: 'Manager'
  action approve(ID:UUID, revision:Integer, note:String) returns Requests;
  @requires: 'Manager'
  action reject(ID:UUID, revision:Integer, note:String) returns Requests;
}