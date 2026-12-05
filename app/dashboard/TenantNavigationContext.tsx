"use client";
import {createContext,useContext} from "react";
import type {TenantNavAccess} from "@/lib/tenantNavigation";
export const TenantNavigationContext=createContext<TenantNavAccess>({owner:false,permissions:[]});
export function useTenantNavigation(){return useContext(TenantNavigationContext);}
