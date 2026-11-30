import { Navigate, Route, Routes } from 'react-router-dom';
import PaginaMapa from './paginas/PaginaMapa';
import PaginaLogin from './paginas/PaginaLogin';
import PaginaAdmin from './paginas/PaginaAdmin';
import RutaProtegida from './componentes/RutaProtegida';

function App() {
  return (
    <Routes>
      <Route path="/" element={<PaginaMapa />} />
      <Route path="/login" element={<PaginaLogin />} />
      <Route
        path="/admin"
        element={
          <RutaProtegida>
            <PaginaAdmin />
          </RutaProtegida>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
