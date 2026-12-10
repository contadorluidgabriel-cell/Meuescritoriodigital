import {Component} from 'react'
import './moduleRecovery.css'
export default class ModuleRecovery extends Component {
 state={failed:false,kind:''}
 static getDerivedStateFromError(error){return {failed:true,kind:error?.name==='TypeError'?'TYPE':error?.name==='ReferenceError'?'REF':'RENDER'}}
 render(){
  if(!this.state.failed)return this.props.children
  return <section className="med-module-recovery" role="alert"><h2>{this.props.label} indisponível</h2><p>Ocorreu uma falha ao exibir esta seção. Seus registros não foram alterados.</p><small>Diagnóstico: {this.props.code}-{this.state.kind}</small><div><button type="button" onClick={()=>this.setState({failed:false,kind:''})}>Tentar novamente</button><button type="button" onClick={this.props.onBack}>Voltar ao Meu Dia</button></div></section>
 }
}