"use client";
import Link from "next/link";
import {useTenantNavigation} from "../TenantNavigationContext";
export default function CustomerImportLink(){const {owner}=useTenantNavigation();return owner?<Link href="/dashboard/customers/import" className="friendly-admin-secondary">Import Customers</Link>:null;}
