import {createContext,useContext,useEffect,useState,useCallback,type ReactNode} from "react"
import {useLocation,useNavigate} from "react-router-dom"
import {useAuth,type CampaignRole} from "@/context/AuthContext"
import {chooseWorkspace,workspaceForPath} from "@/lib/workspace"
type Workspace={role:CampaignRole|null;available:CampaignRole[];selectRole:(role:CampaignRole)=>void;includesCampaign:(id:number)=>boolean}
const Context=createContext<Workspace|null>(null)
export function WorkspaceProvider({children}:{children:ReactNode}){
 const {user,roles,hasCampaignRole}=useAuth()
 const location=useLocation(),navigate=useNavigate()
 const key=user?"bca.workspace."+user.id:""
 const [choice,setChoice]=useState<{key:string;role:CampaignRole|null}>(()=>({key,role:null}))
 let stored: string|null=null
 try{if(key)stored=sessionStorage.getItem(key)}catch{/* storage optional */}
 const preferred=choice.key===key&&choice.role?choice.role:stored
 const routeRole=workspaceForPath(location.pathname)
 const role=chooseWorkspace(roles,preferred,routeRole)
 useEffect(()=>{if(key&&role){try{sessionStorage.setItem(key,role)}catch{/* optional */}}},[key,role])
 const selectRole=useCallback((r:CampaignRole)=>{if(!roles.includes(r))return;setChoice({key,role:r});try{sessionStorage.setItem(key,r)}catch{/* optional */}navigate("/")},[roles,key,navigate])
 const includesCampaign=useCallback((id:number)=>!role||hasCampaignRole(id,role),[role,hasCampaignRole])
 return <Context.Provider value={{role,available:roles,selectRole,includesCampaign}}>{children}</Context.Provider>
}
export function useWorkspace(){const c=useContext(Context);if(!c)throw Error("Workspace provider missing");return c}
