export const CAPTION = 'AutoMiner';
export const FILL = 0.77;
export const NODE_NAMES = new Set(['hull','piston','controls','power','fabrication','cargo','merges','docking','spine','motor','cutter']);
export const SYSTEMS = [
  {id:'all',label:'Whole rig',text:'One extension joins the upright rig to its rotating head. Four drills cut ahead and two widen the opening. Drag around the frame to see the drive from below.'},
  {id:'cutting',label:'Mining head',nodes:['cutter','motor'],links:['spine'],text:'The rotor turns the six drills together. Select a drill to follow it down the shaft.'},
  {id:'feed',label:'Extension',nodes:['piston','merges','fabrication'],links:['spine','docking'],text:'The piston pushes the carriage. A projector carries the pattern for the next segment, with merge blocks along one side and conveyors along the other.'},
  {id:'cargo',label:'Ore transfer',nodes:['spine','docking','cargo'],links:['cutter','motor'],text:'The line runs back through the extension to a pair of facing connectors. A sorter and two ducts lead from the fixed side to the cargo container.'},
  {id:'control',label:'Controls',nodes:['controls','power','fabrication'],text:'The operator stands beside the button panel. Across the frame, a row of six timers sequences the piston, connector and cutoff merge block.'},
  {id:'hub',label:'Levels',text:'Slide the cut through the frame to see the operator platform, the drive and the cargo line.'}
];
const zone=(name,min,max,dir)=>({name,min,max,dir,look:{min,max,fill:0.88}});
export const INSIDE={
  open:'Levels',without:['cutter','motor'],min:[-1.3,-1.3,-19.2],max:[31.3,21.3,43.8],
  shell:{nodes:['hull'],keep:/^$/,also:/^$/,inside:[],outside:[],tall:[]},
  decks:[
    {label:'Platform',floor:13.75,top:18.75,walls:15.6,look:{min:[0,12,0],max:[31,18.75,42],dir:[1,1.5,.42]}},
    {label:'Drive',floor:11.25,top:13.75,walls:12.7,look:{min:[8,9,-20],max:[15,14,19],dir:[1,1.4,.25]}},
    {label:'Base',floor:1.25,top:8.75,walls:4.1,look:{min:[2,0,-7],max:[30,9,22],dir:[.4,1.7,-.9]}}
  ],
  rooms:[
    zone('Operator station',[28.75,13.75,6.25],[31.25,18.75,11.25],[1,.65,-.65]),
    zone('Timer bank',[1.25,13.75,26.25],[3.75,18.75,41.25],[-1,1,.4]),
    zone('Repair unit',[6.25,13.75,18.75],[8.75,18.75,21.25],[-1,1,.36]),
    zone('Piston',[8.75,11.25,3.75],[11.25,13.75,18.75],[1,1,.2]),
    zone('Extension',[8.75,11.25,-13.75],[13.75,13.75,-6.25],[1,1,.3]),
    zone('Cargo container',[21.25,1.25,-6.25],[28.75,8.75,1.25],[1,1,-.6]),
    zone('Sorter',[13.75,3.75,-3.75],[16.25,8.75,-1.25],[.1,1,-1]),
    zone('Battery',[3.75,1.25,18.75],[6.25,8.75,21.25],[-.3,1,.4])
  ]
};
export const ROOM_TEXT={
  'Operator station':'The standing cockpit sits one block behind the button panel.',
  'Timer bank':'Six timers occupy the long edge opposite the operator.',
  'Repair unit':'The build-and-repair unit occupies two cells beside the piston.',
  Piston:'The telescoping shaft extends 9.8 metres from its retracted position in this save.',
  Extension:'The repeat segment shares one merge block with the end of the carriage.',
  'Cargo container':'The large container occupies three cells along each axis.',
  Sorter:'The sorter sits between the fixed connector and the straight duct run.',
  Battery:'One battery is tucked into the frame below the repair unit.'
};

