import {createContext,useContext,useState,useCallback,type ReactNode} from "react"
import {useAuth,type CampaignRole} from "@/context/AuthContext"
import {hiddenCampaignKey,readHiddenCampaigns,toggleCampaignVisibility} from "@/lib/campaign-visibility"
type Workspace={available:CampaignRole[];includesCampaign:(id:number)=>boolean;isHidden:(id:number)=>boolean;toggleHidden:(id:number)=>void;hiddenCount:number}
const Context=createContext<Workspace|null>(null)
function AccountPreferences({children}:{children:ReactNode}){
 const {user,roles,hasCampaignRole}=useAuth()
 const key=user?hiddenCampaignKey(user.id):""
 const [hidden,setHidden]=useState<number[]>(()=>{try{return key?readHiddenCampaigns(localStorage.getItem(key)):[]}catch{return []}})
 const includesCampaign=useCallback((id:number)=>roles.some(r=>hasCampaignRole(id,r)),[roles,hasCampaignRole])
 const isHidden=useCallback((id:number)=>hidden.includes(id),[hidden])
 const toggleHidden=useCallback((id:number)=>{if(!key||!includesCampaign(id))return;setHidden(old=>{const next=toggleCampaignVisibility(old,id);try{localStorage.setItem(key,JSON.stringify(next))}catch{/* session remains usable */}return next})},[key,includesCampaign])
 return <Context.Provider value={{available:roles,includesCampaign,isHidden,toggleHidden,hiddenCount:hidden.length}}>{children}</Context.Provider>
}
export function WorkspaceProvider({children}:{children:ReactNode}){const {user}=useAuth();return <AccountPreferences key={user?.id??"anonymous"}>{children}</AccountPreferences>}
export function useWorkspace(){const c=useContext(Context);if(!c)throw Error("Workspace provider missing");return c}
