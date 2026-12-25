using LeaveService as service from '../srv/leave';

annotate service.Requests with @(
  UI.HeaderInfo: {
    TypeName:'Leave request', TypeNamePlural:'Leave requests',
    Title:{ $Type:'UI.DataField', Value:employee },
    Description:{ $Type:'UI.DataField', Value:status }
  },
  UI.SelectionFields:[employee,status,kind,startsOn],
  UI.LineItem:[
    { $Type:'UI.DataField', Value:employee, Label:'Employee' },
    { $Type:'UI.DataField', Value:kind, Label:'Type' },
    { $Type:'UI.DataField', Value:startsOn, Label:'From' },
    { $Type:'UI.DataField', Value:endsOn, Label:'Through' },
    { $Type:'UI.DataField', Value:units, Label:'Workdays' },
    { $Type:'UI.DataField', Value:status, Label:'Decision' },
    { $Type:'UI.DataField', Value:verification, Label:'SAP checks' }
  ],
  UI.Facets:[{ $Type:'UI.ReferenceFacet', Label:'Request details', Target:'@UI.FieldGroup#Details' }],
  UI.FieldGroup#Details:{Data:[
    { $Type:'UI.DataField', Value:employee, Label:'Employee' },
    { $Type:'UI.DataField', Value:reviewer, Label:'Assigned reviewer' },
    { $Type:'UI.DataField', Value:startsOn, Label:'From' },
    { $Type:'UI.DataField', Value:endsOn, Label:'Through' },
    { $Type:'UI.DataField', Value:units, Label:'Workdays' },
    { $Type:'UI.DataField', Value:reason, Label:'Reason' },
    { $Type:'UI.DataField', Value:verification, Label:'SAP checks' },
    { $Type:'UI.DataField', Value:status, Label:'Status' }
  ]}
);
annotate service.Requests with {
  employee @title:'Employee';
  status @title:'Status';
  kind @title:'Leave type';
  startsOn @title:'Start date';
};