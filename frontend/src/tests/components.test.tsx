import {afterEach,expect,it} from 'vitest'
import {cleanup,render,screen,fireEvent} from '@testing-library/react'
import {QueryClientProvider} from '@tanstack/react-query'
import {MemoryRouter} from 'react-router-dom'
import {client} from '../services/api'
import {Menu,estimate} from '../components/customer/Menu'
import {Tracker} from '../components/common/Order'
import {Loading,Stepper} from '../components/common/UI'
import {Summary} from '../components/customer/Billing'
import type {Dish,Catalog,Session,Order,Bill,Selection} from '../types'
import type {ReactElement} from 'react'
afterEach(()=>cleanup())
const view=(ui:ReactElement)=>render(<MemoryRouter><QueryClientProvider client={client}>{ui}</QueryClientProvider></MemoryRouter>)
const item={_id:'1',name:'Pasta',ingredients:['Pesto'],price:10000,discount:0,available:true,sizes:[{name:'Large',price:1000}],extras:[],veg:true,minutes:12} as unknown as Dish
it('renders dishes, filters by ingredient and handles no matches',()=>{
 view(<Menu catalog={{items:[item,{...item,_id:'2',name:'Toast',ingredients:['Bread'],veg:false}],categories:[]} as unknown as Catalog} s={{} as Session}/>)
 const input=screen.getByLabelText('Search menu')
 fireEvent.change(input,{target:{value:'pesto'}})
 expect(screen.queryByText('Pasta')).toBeTruthy();expect(screen.queryByText('Toast')).toBeNull()
 fireEvent.change(input,{target:{value:'bananas'}});expect(screen.queryByText(/No matching/)).toBeTruthy()
 fireEvent.change(input,{target:{value:''}});fireEvent.click(screen.getByLabelText('Veg only'));expect(screen.queryByText('Toast')).toBeNull()
})
it('previews extras and changes quantity',()=>{
 expect(estimate(item,{size:'Large',qty:2,extras:[]} as unknown as Selection)).toBe(22000)
 let count=1;view(<Stepper qty={count} set={n=>count=n}/>)
 fireEvent.click(screen.getByLabelText('Increase quantity'));expect(count).toBe(2)
})
it('shows loading and safe recovery',()=>{
 const r=render(<Loading/>);expect(screen.getByRole('status')).toBeTruthy()
 r.rerender(<Loading error={new Error('Disconnected')}/>);expect(screen.getByText('Retry')).toBeTruthy()
})
it('renders tracker updates from persisted data',()=>{
 const o={status:'PLACED',lines:[],total:2000,events:[],minutes:5,createdAt:new Date().toISOString()} as unknown as Order
 const r=render(<Tracker o={o}/>);expect(screen.getByText('PLACED')).toBeTruthy()
 r.rerender(<Tracker o={{...o,status:'READY'}}/>);expect(screen.getByText('READY')).toBeTruthy()
})
it('shows remaining balance in rupees',()=>{
 const b={venue:{name:'Cafe'},orders:[],payments:[],total:25000,paid:5000,discount:0,tax:0,subtotal:25000,service:0} as unknown as Bill
 view(<Summary bill={b}/>);expect(screen.getByText('₹200')).toBeTruthy()
})
