namespace leave;

entity Teams { key ID : String(40); }
entity People {
  key ID : String(120);
  displayName : String(100);
  team : String(40);
  reviewer : String(120);
  allowance : Integer;
  personnel : String(8);
}
entity Requests {
  key ID : UUID;
  team : String(40);
  owner : String(120);
  employee : String(100);
  reviewer : String(120);
  kind : String(20);
  startsOn : Date;
  endsOn : Date;
  units : Integer;
  reason : String(240);
  status : String(20);
  verification : String(160);
  revision : Integer;
}
entity Events {
  key ID : UUID;
  requestID : UUID;
  owner : String(120);
  reviewer : String(120);
  actor : String(120);
  occurredAt : Timestamp;
  state : String(20);
  operation : String(15);
  verification : String(160);
  note : String(240);
  revision : Integer;
}