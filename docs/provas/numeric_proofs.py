"""Original isolated CPU experiments. Requires Python 3; no external dependencies."""
import math, random, json, hashlib
from collections import Counter
from pathlib import Path

def weights(seed):
    rng=random.Random(seed)
    bary=[rng.random() for _ in range(3)]; total=sum(bary)
    return [w/total for w in bary]

def affine_proof():
    rng=random.Random(42); max_error=0.; max_difference=0.
    for i in range(2000):
        b=weights(i); uv=[rng.random() for _ in range(3)]; w=[rng.uniform(.1,20) for _ in range(3)]
        normalizer=sum(a/z for a,z in zip(b,w))
        expected=sum(a*v for a,v in zip(b,uv))
        numerator=sum(a*(v*z)/z for a,v,z in zip(b,uv,w))/normalizer
        denominator=sum(a*z/z for a,z in zip(b,w))/normalizer
        max_error=max(max_error,abs(expected-numerator/denominator))
        max_difference=max(max_difference,abs(expected-sum(a*v/z for a,v,z in zip(b,uv,w))/normalizer))
    assert max_error<1e-12
    return {'cases':2000,'max_error':max_error,'max_difference_from_perspective':max_difference}

def quantization_proof():
    d=[-4,0,-3,1,2,-2,3,-1,-3,1,-4,0,3,-1,2,-2]
    levels={max(0,min(255,c+x))//8 for c in range(256) for x in d}
    assert levels==set(range(32))
    return {'cases':256*16,'levels':len(levels),'minimum':min(levels),'maximum':max(levels)}

def loft_proof():
    cases=0; triangles=0; max_error=0
    for n in range(3,17):
        for rings in range(2,9):
            pts=[(math.cos(2*math.pi*j/n)*(1+.1*k),k*.4,math.sin(2*math.pi*j/n)*(.8+.05*k)) for k in range(rings) for j in range(n)]
            pts.extend([(0,0,0),(0,(rings-1)*.4,0)])
            f=[]
            for k in range(rings-1):
                for j in range(n):
                    a=k*n+j;b=k*n+(j+1)%n;c=(k+1)*n+j;d=(k+1)*n+(j+1)%n
                    f.extend([(a,c,b),(b,c,d)])
            for j in range(n):
                f.extend([(rings*n,j,(j+1)%n),(rings*n+1,(rings-1)*n+(j+1)%n,(rings-1)*n+j)])
            edge=Counter(tuple(sorted((t[i],t[(i+1)%3]))) for t in f for i in range(3))
            oriented=Counter((t[i],t[(i+1)%3]) for t in f for i in range(3))
            assert set(edge.values())=={2} and len(pts)-len(edge)+len(f)==2
            assert all(oriented[a,b]==oriented[b,a]==1 for a,b in edge)
            assert len(f)==2*n*rings
            for a,b,c in f:
                u=[pts[b][i]-pts[a][i] for i in range(3)]; v=[pts[c][i]-pts[a][i] for i in range(3)]
                cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
                assert sum(x*x for x in cross)>1e-16
            cases+=1;triangles+=len(f)
    return {'cases':cases,'triangles_checked':triangles,'invariants':'edge incidence, opposite orientation, Euler characteristic, nonzero triangle area'}

def seed_proof():
    def stream(master,node,channel):
        encoded=json.dumps([master,node,channel],separators=(',',':')).encode()
        return random.Random(int.from_bytes(hashlib.sha256(encoded).digest(),'big')).random()
    for i in range(1000):
        a=stream(i,'arm-a','geometry');stream(i,'eyes','hue');stream(i,'arm-b','geometry')
        assert a==stream(i,'arm-a','geometry')
    return {'cases':1000,'invariant':'independent stable streams in Python implementation only'}

def sphere_fit():
    rng=random.Random(53); max_error=0
    for i in range(1000):
        p=[rng.uniform(-1,1) for _ in range(3)]; norm=math.sqrt(sum(x*x for x in p))
        assert norm>1e-12
        q=[x/norm*1.05 for x in p]
        max_error=max(max_error,abs(math.sqrt(sum(x*x for x in q))-1-.05))
    assert max_error<1e-12
    return {'cases':1000,'max_clearance_error':max_error,'scope':'analytic sphere only, no garment mesh or animation'}

def skin_weights():
    rng=random.Random(19); max_error=0; max_removed=0
    for i in range(1000):
        values=[rng.random() for _ in range(rng.randrange(1,13))]; total=sum(values); top=sorted(values,reverse=True)[:4]; kept=sum(top)
        normalized=[x/kept for x in top]; max_error=max(max_error,abs(sum(normalized)-1)); max_removed=max(max_removed,1-kept/total)
        assert len(normalized)<=4 and all(x>=0 for x in normalized)
    assert max_error<1e-12
    return {'cases':1000,'max_normalization_error':max_error,'max_weight_removed':max_removed,'scope':'normalization, not deformation quality'}

if __name__=='__main__':
    result={f.__name__:f() for f in [affine_proof,quantization_proof,loft_proof,seed_proof,sphere_fit,skin_weights]}
    path=Path(__file__).parent/'numeric-results.json';path.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
